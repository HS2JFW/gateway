import { google } from "googleapis";
import { parseSheetValues } from "@/domain/parser";
import type { GatewayDataset, GatewayStation } from "@/domain/types";
import {
  getEffectiveConfig,
  getServiceAccountCredentialsFromConfig,
  type PublicColumnsConfig,
} from "./config-store";
import {
  findCoverageForCallsign,
  loadCoverageIndex,
} from "./coverage-loader";
import { MOCK_SHEET_VALUES } from "./mock-stations";

interface CacheEntry {
  dataset: GatewayDataset;
  expiresAt: number;
}

// Module-level server cache (stores full normalized dataset; public allowlist applied per read)
let memoryCache: CacheEntry | null = null;
let inflightPromise: Promise<GatewayDataset> | null = null;

function attachCoverageOverlays(stations: GatewayStation[]): GatewayStation[] {
  const index = loadCoverageIndex();
  if (Object.keys(index).length === 0) return stations;
  return stations.map((s) => ({
    ...s,
    coverageOverlay: findCoverageForCallsign(s.callsign, index),
  }));
}

export function applyPublicColumnAllowlist(
  stations: GatewayStation[],
  cols: PublicColumnsConfig,
): GatewayStation[] {
  return stations.map((s) => ({
    ...s,
    keeper: cols.keeper ? s.keeper : "-",
    province: cols.province ? s.province : "ไม่ระบุจังหวัด",
    region: cols.province ? s.region : "ไม่ระบุภูมิภาค",
    channelRaw: cols.channel ? s.channelRaw : "",
    channelCode: cols.channel ? s.channelCode : null,
    frequencyMhz: cols.channel ? s.frequencyMhz : null,
    frequencyDisplay: cols.channel ? s.frequencyDisplay : "-",
    band: cols.channel ? s.band : "Other",
    ctcssRaw: cols.ctcssTone ? s.ctcssRaw : "-",
    ctcssCopyValue: cols.ctcssTone ? s.ctcssCopyValue : null,
    modeRaw: cols.mode ? s.modeRaw : "",
    signalMode: cols.mode ? s.signalMode : "ไม่ระบุ",
    linkedNetwork: cols.mode ? s.linkedNetwork : "ไม่ระบุ",
    status: cols.status ? s.status : "ไม่ระบุ",
    locator: cols.locator ? s.locator : "-",
    latitude: cols.latitude && cols.longitude ? s.latitude : null,
    longitude: cols.latitude && cols.longitude ? s.longitude : null,
    locatorLatitude: cols.locator ? s.locatorLatitude : null,
    locatorLongitude: cols.locator ? s.locatorLongitude : null,
    licensedDateRaw: cols.licensedDate ? s.licensedDateRaw : "-",
    licensedDateIso: cols.licensedDate ? s.licensedDateIso : null,
    licenseExpireDateRaw: cols.licenseExpireDate ? s.licenseExpireDateRaw : "-",
    licenseExpireDateIso: cols.licenseExpireDate
      ? s.licenseExpireDateIso
      : null,
    coverageArea: cols.coverageArea ? s.coverageArea : "-",
  }));
}

async function fetchFromGoogleSheets(): Promise<GatewayDataset> {
  const cfg = getEffectiveConfig();
  const sheetId = cfg.sheets.spreadsheetId;
  const useMock = cfg.sheets.useMockData;
  const parseOptions = {
    mismatchThresholdKm: cfg.cache.mismatchThresholdKm,
  };

  if (useMock || !sheetId) {
    const stations = attachCoverageOverlays(
      parseSheetValues(MOCK_SHEET_VALUES, parseOptions),
    );
    return {
      stations,
      source: "mock",
      fetchedAt: new Date().toISOString(),
      isStale: false,
      warning: useMock
        ? "กำลังแสดงข้อมูลจำลอง (โหมด Mock Data)"
        : "ยังไม่ได้ตั้งค่า Google Sheet ID — กำลังแสดงข้อมูลตัวอย่าง (Mock Data)",
    };
  }

  const { credentials } = getServiceAccountCredentialsFromConfig();
  if (!credentials) {
    throw new Error(
      "ยังไม่ได้ตั้งค่า Google Service Account (ตั้งค่าได้ในหน้า /admin หรือ Environment Variables)",
    );
  }

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });

  const sheets = google.sheets({ version: "v4", auth });
  const range = cfg.sheets.range || "A:O";

  const response = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range,
    valueRenderOption: "FORMATTED_VALUE",
  });

  const rawRows = (response.data.values ?? []) as string[][];
  const stations = attachCoverageOverlays(
    parseSheetValues(rawRows, parseOptions),
  );

  return {
    stations,
    source: "google_sheets",
    fetchedAt: new Date().toISOString(),
    isStale: false,
  };
}

export async function getGatewayDataset(options?: {
  forceRefresh?: boolean;
  includeHiddenColumns?: boolean;
}): Promise<GatewayDataset> {
  const cfg = getEffectiveConfig();
  const now = Date.now();

  let rawDataset: GatewayDataset;

  if (!options?.forceRefresh && memoryCache && memoryCache.expiresAt > now) {
    rawDataset = memoryCache.dataset;
  } else if (inflightPromise && !options?.forceRefresh) {
    rawDataset = await inflightPromise;
  } else {
    const loadPromise = (async (): Promise<GatewayDataset> => {
      try {
        const fresh = await fetchFromGoogleSheets();
        memoryCache = {
          dataset: fresh,
          expiresAt: Date.now() + cfg.cache.ttlSeconds * 1000,
        };
        return fresh;
      } catch (error) {
        console.error("[GatewayMap] Failed to fetch Google Sheet:", error);
        if (memoryCache) {
          return {
            ...memoryCache.dataset,
            isStale: true,
            warning:
              "ไม่สามารถเชื่อมต่อ Google Sheets ได้ชั่วคราว — กำลังแสดงข้อมูลจาก Cache ล่าสุด",
          };
        }
        throw error;
      } finally {
        inflightPromise = null;
      }
    })();

    inflightPromise = loadPromise;
    rawDataset = await loadPromise;
  }

  if (options?.includeHiddenColumns) {
    return rawDataset;
  }

  return {
    ...rawDataset,
    stations: applyPublicColumnAllowlist(
      rawDataset.stations,
      cfg.publicColumns,
    ),
  };
}

export function invalidateGatewayCache(): void {
  memoryCache = null;
}
