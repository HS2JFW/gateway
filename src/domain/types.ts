import type { ApplicationStatus } from "./ar01-types";

export type CoordinateSource = "sheet" | "locator_fallback" | "missing";

export interface StationPropagationTier {
  id: "strong" | "good" | "fringe";
  label: string;
  color: string;
  fillOpacity: number;
  maxRadiusKm: number;
  polygon: [number, number][]; // [lng, lat][] closed ring
}

export interface StationApplicationSummary {
  referenceCode: string;
  status: ApplicationStatus;
  associationName: string;
  associationSignedDate: string;
  licenseNumber: string;
  licensedCallsign: string;
  assignedFrequency: string;
  ctcssTone: string;
  licensedDate: string;
  licenseExpireDate: string;
  isPendingLicense: boolean;
}

export type StationBand = "VHF" | "UHF" | "Other";

export type ThailandRegion =
  | "ภาคเหนือ"
  | "ภาคกลาง"
  | "ภาคตะวันออกเฉียงเหนือ"
  | "ภาคตะวันออก"
  | "ภาคตะวันตก"
  | "ภาคใต้"
  | "ไม่ระบุภูมิภาค";

export type DataQualityCode =
  | "missing_coordinates"
  | "locator_fallback"
  | "coordinate_locator_mismatch";

export interface CoverageOverlay {
  imageUrl: string;
  bounds: {
    north: number;
    south: number;
    east: number;
    west: number;
  };
  title?: string;
  description?: string;
}

export interface DataQualityIssue {
  code: DataQualityCode;
  message: string;
  distanceKm?: number;
}

export interface GatewayStation {
  id: string;
  rowNumber: number;
  callsign: string;
  keeper: string;
  province: string;
  region: ThailandRegion;

  channelRaw: string;
  channelCode: string | null;
  frequencyMhz: number | null;
  frequencyDisplay: string;
  band: StationBand;

  ctcssRaw: string;
  ctcssCopyValue: string | null;

  modeRaw: string;
  signalMode: string;
  linkedNetwork: string;

  status: string;

  locator: string;
  latitude: number | null;
  longitude: number | null;
  coordinateSource: CoordinateSource;
  locatorLatitude: number | null;
  locatorLongitude: number | null;

  licensedDateRaw: string;
  licensedDateIso: string | null;
  licenseExpireDateRaw: string;
  licenseExpireDateIso: string | null;

  coverageArea: string;
  coverageOverlay: CoverageOverlay | null;

  /** PDPA privacy metadata when exact coordinates are masked on the server */
  locationMasked?: boolean;
  privacyRadiusKm?: number;
  /** Optional RF propagation contour polygons (e.g. from AR-01 technical data) */
  propagationTiers?: StationPropagationTier[];

  application?: StationApplicationSummary | null;

  qualityIssues: DataQualityIssue[];
}

export interface GatewayDataset {
  stations: GatewayStation[];
  source: "google_sheets" | "mock";
  fetchedAt: string;
  isStale: boolean;
  warning?: string;
}

export interface GatewayFilters {
  search: string;
  province: string;
  region: string;
  linkedNetwork: string;
  band: string;
  status: string;
  onlyIssues: boolean;
}
