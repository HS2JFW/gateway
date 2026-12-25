import {
  formatThaiBuddhistDate,
  type ApplicationStatus,
  type StationApplicationRecord,
  type StationTypeOption,
} from "./ar01-types";
import { getRegionForProvince, normalizeProvince } from "./thailand-regions";
import { computeAnalyticalPropagation } from "./rf-propagation";
import type {
  GatewayStation,
  StationApplicationSummary,
  StationBand,
  StationPropagationTier,
} from "./types";

const PUBLIC_MAP_STATUSES: ApplicationStatus[] = [
  "association_approved",
  "nbtc_revision_requested",
  "license_issued",
];

function mapStationTypeToModeAndNetwork(stationType: StationTypeOption): {
  signalMode: string;
  linkedNetwork: string;
  modeRaw: string;
} {
  switch (stationType) {
    case "echolink":
      return {
        signalMode: "Analog Voice",
        linkedNetwork: "EchoLink",
        modeRaw: "Analog Voice [EchoLink]",
      };
    case "allstarlink":
      return {
        signalMode: "Analog Voice",
        linkedNetwork: "AllStarLink",
        modeRaw: "Analog Voice [AllStarLink]",
      };
    case "dstar":
      return {
        signalMode: "Digital Voice",
        linkedNetwork: "D-STAR",
        modeRaw: "Digital Voice [D-STAR]",
      };
    case "dmr":
      return {
        signalMode: "Digital Voice",
        linkedNetwork: "DMR",
        modeRaw: "Digital Voice [DMR]",
      };
    case "wires":
      return {
        signalMode: "Digital Voice",
        linkedNetwork: "YSF",
        modeRaw: "Digital Voice [WIRES]",
      };
    case "rf_repeater_link":
    default:
      return {
        signalMode: "RF Repeater Link",
        linkedNetwork: "Repeater Link",
        modeRaw: "RF Repeater Link",
      };
  }
}

function parseFrequencyString(raw: string): {
  channelRaw: string;
  channelCode: string | null;
  frequencyMhz: number | null;
  frequencyDisplay: string;
  band: StationBand;
} {
  const clean = raw.trim();
  const freqMatch = clean.match(/(\d{2,3}\.\d+)/);
  const frequencyMhz = freqMatch ? Number(freqMatch[1]) : null;
  const chMatch = clean.match(/\b(V\d{2}|U\d{2})\b/i);
  const channelCode = chMatch ? chMatch[1].toUpperCase() : null;
  const band: StationBand =
    frequencyMhz !== null
      ? frequencyMhz >= 144 && frequencyMhz <= 148
        ? "VHF"
        : frequencyMhz >= 430 && frequencyMhz <= 440
          ? "UHF"
          : "Other"
      : "VHF";
  const frequencyDisplay =
    frequencyMhz !== null ? `${frequencyMhz.toFixed(4)} MHz` : clean || "-";
  return {
    channelRaw: clean,
    channelCode,
    frequencyMhz,
    frequencyDisplay,
    band,
  };
}

function buildApplicationSummary(
  app: StationApplicationRecord,
): StationApplicationSummary {
  const lic = app.license;
  return {
    referenceCode: app.referenceCode,
    status: app.status,
    associationName: app.association.associationName || "",
    associationSignedDate: formatThaiBuddhistDate(app.association.signedDate),
    licenseNumber: lic?.licenseNumber || "",
    licensedCallsign: lic?.stationCallsign || app.payload.applicantCallsign,
    assignedFrequency:
      lic?.assignedFrequency || app.payload.expectedFrequency1 || "",
    ctcssTone: lic?.ctcssTone || "",
    licensedDate: formatThaiBuddhistDate(lic?.licensedDate),
    licenseExpireDate: formatThaiBuddhistDate(lic?.licenseExpireDate),
    isPendingLicense: app.status !== "license_issued",
  };
}

function statusLabelForMap(status: ApplicationStatus): string {
  switch (status) {
    case "license_issued":
      return "ได้รับใบอนุญาต (AR-01)";
    case "nbtc_revision_requested":
      return "อยู่ระหว่างขออนุญาต (กสทช. ส่งกลับแก้ไข)";
    case "association_approved":
    default:
      return "อยู่ระหว่างขออนุญาต (รอ กสทช.)";
  }
}

/**
 * Merges Control-Association-approved and NBTC-licensed AR-01 applications
 * into the public GatewayStation list:
 * - Respects `locationConsent` (PDPA: only plots exact coordinates when `"agree"`).
 * - Deduplicates against existing Google Sheet stations by Callsign, attaching
 *   the AR-01 progress / license metadata to the existing station instead of creating a duplicate pin.
 */
export function mergeApplicationsIntoStations(
  sheetStations: GatewayStation[],
  applications: StationApplicationRecord[],
): GatewayStation[] {
  const result = sheetStations.map((s) => ({ ...s }));
  const indexByCallsign = new Map<string, number>();
  for (let i = 0; i < result.length; i++) {
    const key = result[i].callsign.trim().toUpperCase();
    if (key && key !== "E25??") indexByCallsign.set(key, i);
  }

  for (const app of applications) {
    if (!PUBLIC_MAP_STATUSES.includes(app.status)) continue;

    const licensedCallsign =
      app.status === "license_issued"
        ? (app.license?.stationCallsign || "").trim().toUpperCase()
        : "";
    const displayCallsign =
      licensedCallsign && licensedCallsign !== "-" ? licensedCallsign : "E25??";

    const summary = buildApplicationSummary(app);

    const consentAgree = app.payload.locationConsent === "agree";
    let propagationTiers: StationPropagationTier[] | undefined;
    if (consentAgree) {
      const est = computeAnalyticalPropagation(app.payload);
      if (est.valid && est.tiers.length > 0) {
        propagationTiers = est.tiers.map((t) => ({
          id: t.id,
          label: t.label,
          color: t.color,
          fillOpacity: t.fillOpacity,
          maxRadiusKm: t.maxRadiusKm,
          polygon: t.polygon,
        }));
      }
    }

    // If this licensed callsign already exists in Google Sheet, enrich it without duplicating the pin
    const existingIdx =
      displayCallsign !== "E25??"
        ? indexByCallsign.get(displayCallsign)
        : undefined;
    if (existingIdx !== undefined) {
      const existing = result[existingIdx];
      result[existingIdx] = {
        ...existing,
        application: summary,
        ...(propagationTiers ? { propagationTiers } : {}),
        licensedDateRaw:
          existing.licensedDateRaw || summary.licensedDate || "",
        licenseExpireDateRaw:
          existing.licenseExpireDateRaw || summary.licenseExpireDate || "",
      };
      continue;
    }

    const { signalMode, linkedNetwork, modeRaw } =
      mapStationTypeToModeAndNetwork(app.payload.stationType);
    const freqInfo = parseFrequencyString(
      app.license?.assignedFrequency || app.payload.expectedFrequency1 || "",
    );

    const parsedLat = Number(app.payload.latitude);
    const parsedLng = Number(app.payload.longitude);
    const hasValidCoords =
      consentAgree &&
      app.payload.latitude.trim() !== "" &&
      app.payload.longitude.trim() !== "" &&
      Number.isFinite(parsedLat) &&
      Number.isFinite(parsedLng);

    const ctcssRaw = app.license?.ctcssTone?.trim() || "";
    const ctcssMatch = ctcssRaw.match(/(\d{2,3}\.\d)/);

    const station: GatewayStation = {
      id: `ar01-${app.referenceCode}`,
      rowNumber: 0,
      callsign: displayCallsign,
      keeper: app.payload.applicantCallsign.trim().toUpperCase(),
      province: normalizeProvince(app.payload.stationProvince),
      region: getRegionForProvince(normalizeProvince(app.payload.stationProvince)),
      channelRaw: freqInfo.channelRaw,
      channelCode: freqInfo.channelCode,
      frequencyMhz: freqInfo.frequencyMhz,
      frequencyDisplay: freqInfo.frequencyDisplay,
      band: freqInfo.band,
      ctcssRaw,
      ctcssCopyValue: ctcssMatch ? ctcssMatch[1] : null,
      modeRaw,
      signalMode,
      linkedNetwork,
      status: statusLabelForMap(app.status),
      locator: consentAgree ? app.payload.gridLocator.trim().toUpperCase() : "",
      latitude: hasValidCoords ? parsedLat : null,
      longitude: hasValidCoords ? parsedLng : null,
      coordinateSource: hasValidCoords ? "sheet" : "missing",
      locatorLatitude: null,
      locatorLongitude: null,
      licensedDateRaw: summary.licensedDate,
      licensedDateIso: app.license?.licensedDate || null,
      licenseExpireDateRaw: summary.licenseExpireDate,
      licenseExpireDateIso: app.license?.licenseExpireDate || null,
      coverageArea: "",
      coverageOverlay: null,
      ...(propagationTiers ? { propagationTiers } : {}),
      application: summary,
      qualityIssues: [],
    };

    if (displayCallsign !== "E25??") {
      indexByCallsign.set(displayCallsign, result.length);
    }
    result.push(station);
  }

  return result;
}
