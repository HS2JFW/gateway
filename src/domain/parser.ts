import {
  haversineKm,
  isWithinThailand,
  maidenheadToLatLng,
} from "./maidenhead";
import { getRegionForProvince, normalizeProvince } from "./thailand-regions";
import type {
  CoordinateSource,
  DataQualityIssue,
  GatewayStation,
  StationBand,
} from "./types";

/**
 * Server-side Public Column Allowlist (13 columns).
 * Intentionally excludes redundant "Directory" and "LatLong" columns
 * as well as any internal/private columns that might exist in the Sheet.
 */
const ALLOWED_HEADER_MAP: Record<string, keyof RawAllowedRow> = {
  latitude: "latitude",
  longitude: "longitude",
  locator: "locator",
  channel: "channel",
  mode: "mode",
  status: "status",
  "call sign": "callsign",
  callsign: "callsign",
  keeper: "keeper",
  province: "province",
  "ctcss tone": "ctcssTone",
  ctcss: "ctcssTone",
  "licensed date": "licensedDate",
  "license date": "licensedDate",
  "license expire date": "licenseExpireDate",
  "coverage area": "coverageArea",
};

interface RawAllowedRow {
  latitude: string;
  longitude: string;
  locator: string;
  channel: string;
  mode: string;
  status: string;
  callsign: string;
  keeper: string;
  province: string;
  ctcssTone: string;
  licensedDate: string;
  licenseExpireDate: string;
  coverageArea: string;
}

const THAI_MONTHS: Record<string, number> = {
  มกราคม: 1,
  "ม.ค.": 1,
  กุมภาพันธ์: 2,
  "ก.พ.": 2,
  มีนาคม: 3,
  "มี.ค.": 3,
  เมษายน: 4,
  "เม.ย.": 4,
  พฤษภาคม: 5,
  "พ.ค.": 5,
  มิถุนายน: 6,
  "มิ.ย.": 6,
  กรกฎาคม: 7,
  "ก.ค.": 7,
  สิงหาคม: 8,
  "ส.ค.": 8,
  กันยายน: 9,
  "ก.ย.": 9,
  ตุลาคม: 10,
  "ต.ค.": 10,
  พฤศจิกายน: 11,
  "พ.ย.": 11,
  ธันวาคม: 12,
  "ธ.ค.": 12,
};

const MISMATCH_THRESHOLD_KM = 100;

export function parseThaiDateToIso(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Format 1: D/M/YYYY (Buddhist Era or CE), e.g., 13/6/2561
  const slashMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]);
    let year = Number(slashMatch[3]);
    if (year > 2400) year -= 543;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // Format 2: "12 มิถุนายน 2563"
  const thaiMatch = trimmed.match(/^(\d{1,2})\s+([^\s]+)\s+(\d{4})$/);
  if (thaiMatch) {
    const day = Number(thaiMatch[1]);
    const month = THAI_MONTHS[thaiMatch[2]];
    let year = Number(thaiMatch[3]);
    if (year > 2400) year -= 543;
    if (month && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // Format 3: ISO YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return trimmed;
  }

  return null;
}

export function parseMode(modeRaw: string): {
  signalMode: string;
  linkedNetwork: string;
} {
  const trimmed = modeRaw.trim();
  if (!trimmed) {
    return { signalMode: "ไม่ระบุ", linkedNetwork: "ไม่ระบุ" };
  }

  // e.g., "Analog Voice [EchoLink]" or "Digital Voice [DMR]"
  const bracketMatch = trimmed.match(/^(.+?)\s*\[([^\]]+)\]\s*$/);
  if (bracketMatch) {
    return {
      signalMode: bracketMatch[1].trim() || "ไม่ระบุ",
      linkedNetwork: bracketMatch[2].trim() || "ไม่ระบุ",
    };
  }

  // Fallback if only one value is present (e.g., "EchoLink" or "DMR")
  return {
    signalMode: trimmed,
    linkedNetwork: trimmed,
  };
}

export function parseChannel(channelRaw: string): {
  channelCode: string | null;
  frequencyMhz: number | null;
  frequencyDisplay: string;
  band: StationBand;
} {
  const trimmed = channelRaw.trim();
  if (!trimmed) {
    return {
      channelCode: null,
      frequencyMhz: null,
      frequencyDisplay: "-",
      band: "Other",
    };
  }

  // Extract channel code prefix like "V81" or "U12" before "-"
  const codeMatch = trimmed.match(/^([A-Za-z0-9]+)\s*[-–]/);
  const channelCode = codeMatch ? codeMatch[1].trim() : null;

  // Extract frequency number in MHz (e.g., 145.7625 or 438.500)
  const freqMatch = trimmed.match(/(\d{2,4}\.\d{2,5})/);
  const frequencyMhz = freqMatch ? Number(freqMatch[1]) : null;

  let band: StationBand = "Other";
  if (frequencyMhz !== null) {
    if (frequencyMhz >= 30 && frequencyMhz < 300) {
      band = "VHF";
    } else if (frequencyMhz >= 300 && frequencyMhz <= 3000) {
      band = "UHF";
    }
  } else if (channelCode?.toUpperCase().startsWith("V")) {
    band = "VHF";
  } else if (channelCode?.toUpperCase().startsWith("U")) {
    band = "UHF";
  }

  const frequencyDisplay =
    frequencyMhz !== null ? `${frequencyMhz.toFixed(4)} MHz` : trimmed;

  return {
    channelCode,
    frequencyMhz,
    frequencyDisplay,
    band,
  };
}

export function parseCtcssCopyValue(ctcssRaw: string): string | null {
  const match = ctcssRaw.match(/(\d{2,3}(?:\.\d+)?)/);
  return match ? match[1] : null;
}

function parseNumberStrict(value: string): number | null {
  const cleaned = value.trim().replace(/,/g, "");
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export interface ParseSheetOptions {
  mismatchThresholdKm?: number;
}

/**
 * Parses a raw 2D matrix from Google Sheets (first row = headers) into
 * validated, normalized GatewayStation objects using the public allowlist.
 */
export function parseSheetValues(
  rows: string[][],
  options?: ParseSheetOptions,
): GatewayStation[] {
  if (rows.length < 2) return [];
  const mismatchThresholdKm =
    options?.mismatchThresholdKm ?? MISMATCH_THRESHOLD_KM;

  const headerRow = rows[0];
  const columnIndices: Partial<Record<keyof RawAllowedRow, number>> = {};

  headerRow.forEach((cell, idx) => {
    const normalizedHeader = cell.trim().toLowerCase().replace(/\s+/g, " ");
    const mappedField = ALLOWED_HEADER_MAP[normalizedHeader];
    if (mappedField && columnIndices[mappedField] === undefined) {
      columnIndices[mappedField] = idx;
    }
  });

  const stations: GatewayStation[] = [];
  const seenIds = new Map<string, number>();

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const getCell = (field: keyof RawAllowedRow): string => {
      const idx = columnIndices[field];
      if (idx === undefined) return "";
      return (row[idx] ?? "").toString().trim();
    };

    const callsign = getCell("callsign").toUpperCase();
    const channelRaw = getCell("channel");
    const provinceRaw = getCell("province");

    // Skip completely empty rows
    if (!callsign && !channelRaw && !provinceRaw) {
      continue;
    }

    const rowNumber = i + 1;
    const rawCallsign = callsign === "-" ? "" : callsign;
    const keeper = getCell("keeper").toUpperCase() || "-";
    const effectiveCallsign =
      rawCallsign || (keeper !== "-" ? keeper : "");
    const baseId = effectiveCallsign || `ROW-${rowNumber}`;
    const dupCount = seenIds.get(baseId) ?? 0;
    seenIds.set(baseId, dupCount + 1);
    const id = dupCount === 0 ? baseId : `${baseId}-${dupCount + 1}`;

    const province = normalizeProvince(provinceRaw);
    const region = getRegionForProvince(province);
    const { channelCode, frequencyMhz, frequencyDisplay, band } =
      parseChannel(channelRaw);
    const { signalMode, linkedNetwork } = parseMode(getCell("mode"));
    const ctcssRaw = getCell("ctcssTone");
    const ctcssCopyValue = parseCtcssCopyValue(ctcssRaw);
    const status = getCell("status") || "ไม่ระบุ";
    const locator = getCell("locator").toUpperCase();

    const rawLat = parseNumberStrict(getCell("latitude"));
    const rawLng = parseNumberStrict(getCell("longitude"));
    const locatorCoords = locator ? maidenheadToLatLng(locator) : null;

    const qualityIssues: DataQualityIssue[] = [];
    let latitude: number | null = null;
    let longitude: number | null = null;
    let coordinateSource: CoordinateSource = "missing";

    if (
      rawLat !== null &&
      rawLng !== null &&
      isWithinThailand(rawLat, rawLng)
    ) {
      latitude = rawLat;
      longitude = rawLng;
      coordinateSource = "sheet";

      // Cross-check sheet coordinates against Grid Locator
      if (locatorCoords) {
        const distKm = Math.round(
          haversineKm({ lat: rawLat, lng: rawLng }, locatorCoords),
        );
        if (distKm > mismatchThresholdKm) {
          qualityIssues.push({
            code: "coordinate_locator_mismatch",
            message: `พิกัดใน Sheet ห่างจาก Grid Locator (${locator}) ประมาณ ${distKm.toLocaleString()} กม.`,
            distanceKm: distKm,
          });
        }
      }
    } else if (
      locatorCoords &&
      isWithinThailand(locatorCoords.lat, locatorCoords.lng)
    ) {
      latitude = locatorCoords.lat;
      longitude = locatorCoords.lng;
      coordinateSource = "locator_fallback";
      qualityIssues.push({
        code: "locator_fallback",
        message: `พิกัดโดยประมาณจาก Grid Locator (${locator}) เนื่องจาก Lat/Long ว่างหรืออยู่นอกประเทศไทย`,
      });
    } else {
      coordinateSource = "missing";
      qualityIssues.push({
        code: "missing_coordinates",
        message: "ไม่มีพิกัดที่ถูกต้อง (ไม่สามารถแสดงหมุดบนแผนที่ได้)",
      });
    }

    const licensedDateRaw = getCell("licensedDate");
    const licenseExpireDateRaw = getCell("licenseExpireDate");

    stations.push({
      id,
      rowNumber,
      callsign: effectiveCallsign || `ไม่ระบุ (${rowNumber})`,
      keeper,
      province,
      region,
      channelRaw,
      channelCode,
      frequencyMhz,
      frequencyDisplay,
      band,
      ctcssRaw: ctcssRaw || "-",
      ctcssCopyValue,
      modeRaw: getCell("mode"),
      signalMode,
      linkedNetwork,
      status,
      locator: locator || "-",
      latitude,
      longitude,
      coordinateSource,
      locatorLatitude: locatorCoords?.lat ?? null,
      locatorLongitude: locatorCoords?.lng ?? null,
      licensedDateRaw: licensedDateRaw || "-",
      licensedDateIso: parseThaiDateToIso(licensedDateRaw),
      licenseExpireDateRaw: licenseExpireDateRaw || "-",
      licenseExpireDateIso: parseThaiDateToIso(licenseExpireDateRaw),
      coverageArea: getCell("coverageArea") || "-",
      coverageOverlay: null,
      qualityIssues,
    });
  }

  return stations;
}
