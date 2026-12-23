import { google } from "googleapis";
import { parseSheetValues } from "@/domain/parser";
import type { GatewayDataset, GatewayStation } from "@/domain/types";
import {
  findCoverageForCallsign,
  loadCoverageIndex,
} from "./coverage-loader";
import { MOCK_SHEET_VALUES } from "./mock-stations";

function attachCoverageOverlays(stations: GatewayStation[]): GatewayStation[] {
  const index = loadCoverageIndex();
  if (Object.keys(index).length === 0) return stations;
  return stations.map((s) => ({
    ...s,
    coverageOverlay: findCoverageForCallsign(s.callsign, index),
  }));
}

interface CacheEntry {
  dataset: GatewayDataset;
  expiresAt: number;
}

const DEFAULT_TTL_SECONDS = 300; // 5 minutes

// Module-level server cache (persists across requests in Node runtime)
let memoryCache: CacheEntry | null = null;
let inflightPromise: Promise<GatewayDataset> | null = null;

function getCacheTtlMs(): number {
  const envVal = Number(process.env.GATEWAY_CACHE_TTL_SECONDS);
  if (Number.isFinite(envVal) && envVal >= 10) {
    return envVal * 1000;
  }
  return DEFAULT_TTL_SECONDS * 1000;
}

function getServiceAccountCredentials(): {
  client_email: string;
  private_key: string;
} | null {
  const jsonEnv = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (jsonEnv) {
    const parsed = JSON.parse(jsonEnv) as {
      client_email?: string;
      private_key?: string;
    };
    if (parsed.client_email && parsed.private_key) {
      return {
        client_email: parsed.client_email,
        private_key: parsed.private_key.replace(/\\n/g, "\n"),
      };
    }
  }

  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const key = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim();
  if (email && key) {
    return {
      client_email: email,
      private_key: key.replace(/\\n/g, "\n"),
    };
  }

  return null;
}

async function fetchFromGoogleSheets(): Promise<GatewayDataset> {
  const sheetId = process.env.GOOGLE_SHEET_ID?.trim();
  const useMock = process.env.USE_MOCK_DATA === "true";

  if (useMock || !sheetId) {
    const stations = attachCoverageOverlays(parseSheetValues(MOCK_SHEET_VALUES));
    return {
      stations,
      source: "mock",
      fetchedAt: new Date().toISOString(),
      isStale: false,
      warning: useMock
        ? "กำลังแสดงข้อมูลจำลอง (USE_MOCK_DATA=true)"
        : "ยังไม่ได้ตั้งค่า GOOGLE_SHEET_ID — กำลังแสดงข้อมูลตัวอย่าง (Mock Data)",
    };
  }

  const credentials = getServiceAccountCredentials();
  if (!credentials) {
    throw new Error(
      "Missing Google Service Account credentials (GOOGLE_SERVICE_ACCOUNT_JSON or EMAIL/PRIVATE_KEY).",
    );
  }

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });

  const sheets = google.sheets({ version: "v4", auth });
  const range = process.env.GOOGLE_SHEET_RANGE?.trim() || "A:O";

  const response = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range,
    valueRenderOption: "FORMATTED_VALUE",
  });

  const rawRows = (response.data.values ?? []) as string[][];
  const stations = attachCoverageOverlays(parseSheetValues(rawRows));

  return {
    stations,
    source: "google_sheets",
    fetchedAt: new Date().toISOString(),
    isStale: false,
  };
}

export async function getGatewayDataset(options?: {
  forceRefresh?: boolean;
}): Promise<GatewayDataset> {
  const now = Date.now();

  if (!options?.forceRefresh && memoryCache && memoryCache.expiresAt > now) {
    return memoryCache.dataset;
  }

  if (inflightPromise && !options?.forceRefresh) {
    return inflightPromise;
  }

  const loadPromise = (async (): Promise<GatewayDataset> => {
    try {
      const fresh = await fetchFromGoogleSheets();
      memoryCache = {
        dataset: fresh,
        expiresAt: Date.now() + getCacheTtlMs(),
      };
      return fresh;
    } catch (error) {
      console.error("[GatewayMap] Failed to fetch Google Sheet:", error);
      // Stale-while-revalidate fallback: serve last known good snapshot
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
  return loadPromise;
}

export function invalidateGatewayCache(): void {
  memoryCache = null;
}
