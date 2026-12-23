import type { AntennaPatternOption, Ar01FormPayload } from "./ar01-types";

export interface FeedlinePreset {
  name: string;
  lossDbPer100mAt145Mhz: number;
}

export const FEEDLINE_PRESETS: FeedlinePreset[] = [
  { name: "RG-58", lossDbPer100mAt145Mhz: 18.0 },
  { name: "RG-8X", lossDbPer100mAt145Mhz: 13.5 },
  { name: "5D-FB", lossDbPer100mAt145Mhz: 9.2 },
  { name: "RG-8 / RG-213", lossDbPer100mAt145Mhz: 7.5 },
  { name: "8D-FB", lossDbPer100mAt145Mhz: 6.4 },
  { name: "10D-FB", lossDbPer100mAt145Mhz: 5.0 },
  { name: "12D-FB", lossDbPer100mAt145Mhz: 4.1 },
  { name: "LMR-400", lossDbPer100mAt145Mhz: 4.9 },
  { name: 'Heliax 1/2" (LDF4-50A)', lossDbPer100mAt145Mhz: 2.8 },
  { name: 'Heliax 7/8" (LDF5-50A)', lossDbPer100mAt145Mhz: 1.5 },
];

export interface PropagationTier {
  id: "strong" | "good" | "fringe";
  label: string;
  thresholdDbm: number;
  color: string;
  fillOpacity: number;
  maxRadiusKm: number;
  polygon: [number, number][]; // [lng, lat][] closed ring
}

export interface PropagationEstimate {
  valid: boolean;
  reason?: string;
  mode: "analytical" | "terrain_srtm";
  latitude: number;
  longitude: number;
  frequencyMhz: number;
  txPowerWatts: number;
  txPowerDbm: number;
  antennaGainDbd: number;
  antennaGainDbi: number;
  antennaHeightM: number;
  antennaPattern: AntennaPatternOption;
  azimuthDeg: number;
  feedlineType: string;
  feedlineLengthM: number;
  feedlineLossDb: number;
  connectorLossDb: number;
  erpDbm: number;
  erpWatts: number;
  eirpDbm: number;
  eirpWatts: number;
  radioHorizonKm: number;
  tiers: PropagationTier[];
}

const CONNECTOR_LOSS_DB = 0.5;
const RX_ANTENNA_HEIGHT_M = 1.5; // Standard handheld / mobile RX height
const RX_ANTENNA_GAIN_DBI = 0.0; // Typical 0 dBi rubber duck / mobile whip

function parseNumeric(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const match = raw.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  if (!match) return fallback;
  const n = Number(match[0]);
  return Number.isFinite(n) ? n : fallback;
}

export function estimateFeedlineLossPer100m(feedlineType: string): number {
  const clean = feedlineType.trim().toLowerCase();
  if (!clean) return 7.5; // Default RG-8 class
  for (const preset of FEEDLINE_PRESETS) {
    const key = preset.name.toLowerCase().split(" ")[0];
    if (clean.includes(key)) {
      return preset.lossDbPer100mAt145Mhz;
    }
  }
  if (clean.includes("heliax") && clean.includes("7/8")) return 1.5;
  if (clean.includes("heliax") || clean.includes("ldf4")) return 2.8;
  if (clean.includes("rg213") || clean.includes("rg-213")) return 7.5;
  if (clean.includes("rg58")) return 18.0;
  if (clean.includes("lmr400")) return 4.9;
  return 7.5;
}

/**
 * Relative directional antenna gain offset (in dB, <= 0) at angle deltaDeg from boresight.
 */
export function antennaPatternOffsetDb(
  pattern: AntennaPatternOption,
  deltaDeg: number,
): number {
  if (pattern === "omni") return 0;
  const rad = (deltaDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  if (pattern === "semi_omni") {
    // Cardioid-like offset dipole / folded dipole (~6 dB front-to-back)
    return -3.0 * (1 - cos);
  }
  // Directional Yagi (~14 dB front-to-back, narrower main lobe)
  const factor = Math.pow(Math.max(0, (1 + cos) / 2), 1.8);
  return -14.0 * (1 - factor);
}

/**
 * Okumura-Hata Suburban/Open VHF path loss (dB) at distance dKm (> 0.1 km).
 */
export function okumuraHataPathLossDb(
  freqMhz: number,
  txHeightM: number,
  rxHeightM: number,
  dKm: number,
): number {
  const f = Math.max(28, freqMhz);
  const ht = Math.max(2, txHeightM);
  const hr = Math.max(1, rxHeightM);
  const d = Math.max(0.2, dKm);

  const aHr =
    (1.1 * Math.log10(f) - 0.7) * hr - (1.56 * Math.log10(f) - 0.8);
  const urbanLoss =
    69.55 +
    26.16 * Math.log10(f) -
    13.82 * Math.log10(ht) -
    aHr +
    (44.9 - 6.55 * Math.log10(ht)) * Math.log10(d);

  // Suburban correction (more representative for Thai provincial VHF gateways)
  const suburbanCorrection =
    2 * Math.pow(Math.log10(f / 28), 2) + 5.4;

  return Math.max(40, urbanLoss - suburbanCorrection);
}

/**
 * Solves for distance (km) where received power equals thresholdDbm.
 */
function solveDistanceKm(
  eirpDbm: number,
  freqMhz: number,
  txHeightM: number,
  thresholdDbm: number,
  patternOffsetDb: number,
): number {
  const maxAllowedPathLoss = eirpDbm + patternOffsetDb + RX_ANTENNA_GAIN_DBI - thresholdDbm;
  if (maxAllowedPathLoss <= 45) return 0.5;

  // Binary search in [0.2, 120] km
  let lo = 0.2;
  let hi = 120;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const loss = okumuraHataPathLossDb(freqMhz, txHeightM, RX_ANTENNA_HEIGHT_M, mid);
    if (loss < maxAllowedPathLoss) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return Number(((lo + hi) / 2).toFixed(2));
}

/**
 * Moves from (lat, lng) along bearingDeg for distanceKm on a spherical Earth.
 */
export function destinationPoint(
  lat: number,
  lng: number,
  bearingDeg: number,
  distanceKm: number,
): [number, number] {
  const R = 6371;
  const d = distanceKm / R;
  const brng = (bearingDeg * Math.PI) / 180;
  const lat1 = (lat * Math.PI) / 180;
  const lng1 = (lng * Math.PI) / 180;

  const sinLat2 =
    Math.sin(lat1) * Math.cos(d) +
    Math.cos(lat1) * Math.sin(d) * Math.cos(brng);
  const lat2 = Math.asin(Math.max(-1, Math.min(1, sinLat2)));
  const y = Math.sin(brng) * Math.sin(d) * Math.cos(lat1);
  const x = Math.cos(d) - Math.sin(lat1) * Math.sin(lat2);
  const lng2 = lng1 + Math.atan2(y, x);

  return [
    Number(((lng2 * 180) / Math.PI).toFixed(5)),
    Number(((lat2 * 180) / Math.PI).toFixed(5)),
  ];
}

export function extractBaseRfParams(payload: Ar01FormPayload) {
  const lat = parseNumeric(payload.latitude, NaN);
  const lng = parseNumeric(payload.longitude, NaN);
  const freqMhz = parseNumeric(payload.expectedFrequency1, 145.75);
  const txPowerWatts = Math.max(0.5, parseNumeric(payload.txPowerWatts, 10));
  const antennaGainDbd = parseNumeric(payload.txAntenna.gainDbd, 3.0);
  const antennaHeightM = Math.max(2, parseNumeric(payload.txAntenna.heightMeters, 10));
  const feedlineLengthM = Math.max(0, parseNumeric(payload.txAntenna.feedlineLength, 15));
  const feedlineType = payload.txAntenna.feedlineType || "RG-8";
  const azimuthDeg = ((parseNumeric(payload.txAntenna.azimuthDeg, 0) % 360) + 360) % 360;
  const antennaPattern: AntennaPatternOption =
    payload.txAntenna.pattern === "semi_omni" ||
    payload.txAntenna.pattern === "directional"
      ? payload.txAntenna.pattern
      : "omni";

  const txPowerDbm = 10 * Math.log10(txPowerWatts * 1000);
  const lossPer100m = estimateFeedlineLossPer100m(feedlineType);
  const feedlineLossDb = Number(((feedlineLengthM / 100) * lossPer100m).toFixed(2));
  const antennaGainDbi = Number((antennaGainDbd + 2.15).toFixed(2));
  const erpDbm = Number(
    (txPowerDbm - feedlineLossDb - CONNECTOR_LOSS_DB + antennaGainDbd).toFixed(2),
  );
  const erpWatts = Number((Math.pow(10, (erpDbm - 30) / 10)).toFixed(2));
  const eirpDbm = Number((erpDbm + 2.15).toFixed(2));
  const eirpWatts = Number((Math.pow(10, (eirpDbm - 30) / 10)).toFixed(2));
  const radioHorizonKm = Number(
    (4.12 * (Math.sqrt(antennaHeightM) + Math.sqrt(RX_ANTENNA_HEIGHT_M))).toFixed(1),
  );

  return {
    lat,
    lng,
    freqMhz,
    txPowerWatts,
    txPowerDbm: Number(txPowerDbm.toFixed(2)),
    antennaGainDbd,
    antennaGainDbi,
    antennaHeightM,
    antennaPattern,
    azimuthDeg,
    feedlineType,
    feedlineLengthM,
    feedlineLossDb,
    connectorLossDb: CONNECTOR_LOSS_DB,
    erpDbm,
    erpWatts,
    eirpDbm,
    eirpWatts,
    radioHorizonKm,
  };
}

export const SIGNAL_TIER_SPECS = [
  {
    id: "fringe" as const,
    label: "ขอบสัญญาณ (Fringe / Base ≥ -116 dBm)",
    thresholdDbm: -116,
    color: "#f59e0b",
    fillOpacity: 0.16,
  },
  {
    id: "good" as const,
    label: "รถยนต์ (Mobile ≥ -107 dBm)",
    thresholdDbm: -107,
    color: "#3b82f6",
    fillOpacity: 0.24,
  },
  {
    id: "strong" as const,
    label: "วิทยุมือถือ (Handheld ≥ -95 dBm)",
    thresholdDbm: -95,
    color: "#10b981",
    fillOpacity: 0.34,
  },
];

/**
 * Fast, deterministic analytical RF Propagation Estimate (< 5 ms, offline-safe).
 */
export function computeAnalyticalPropagation(
  payload: Ar01FormPayload,
): PropagationEstimate {
  const base = extractBaseRfParams(payload);
  if (!Number.isFinite(base.lat) || !Number.isFinite(base.lng)) {
    return {
      valid: false,
      reason: "กรุณาระบุพิกัด Latitude และ Longitude ในส่วนที่ 4 เพื่อคำนวณการแพร่กระจายคลื่น",
      mode: "analytical",
      latitude: 13.7563,
      longitude: 100.5018,
      frequencyMhz: base.freqMhz,
      txPowerWatts: base.txPowerWatts,
      txPowerDbm: base.txPowerDbm,
      antennaGainDbd: base.antennaGainDbd,
      antennaGainDbi: base.antennaGainDbi,
      antennaHeightM: base.antennaHeightM,
      antennaPattern: base.antennaPattern,
      azimuthDeg: base.azimuthDeg,
      feedlineType: base.feedlineType,
      feedlineLengthM: base.feedlineLengthM,
      feedlineLossDb: base.feedlineLossDb,
      connectorLossDb: base.connectorLossDb,
      erpDbm: base.erpDbm,
      erpWatts: base.erpWatts,
      eirpDbm: base.eirpDbm,
      eirpWatts: base.eirpWatts,
      radioHorizonKm: base.radioHorizonKm,
      tiers: [],
    };
  }

  const radialCount = 36;
  const tiers: PropagationTier[] = SIGNAL_TIER_SPECS.map((spec) => {
    const ring: [number, number][] = [];
    let maxR = 0;

    for (let i = 0; i < radialCount; i++) {
      const bearing = (i * 360) / radialCount;
      const delta = bearing - base.azimuthDeg;
      const patternOffset = antennaPatternOffsetDb(base.antennaPattern, delta);
      const distKm = solveDistanceKm(
        base.eirpDbm,
        base.freqMhz,
        base.antennaHeightM,
        spec.thresholdDbm,
        patternOffset,
      );
      if (distKm > maxR) maxR = distKm;
      ring.push(destinationPoint(base.lat, base.lng, bearing, distKm));
    }
    ring.push(ring[0]);

    return {
      ...spec,
      maxRadiusKm: Number(maxR.toFixed(1)),
      polygon: ring,
    };
  });

  return {
    valid: true,
    mode: "analytical",
    latitude: base.lat,
    longitude: base.lng,
    frequencyMhz: base.freqMhz,
    txPowerWatts: base.txPowerWatts,
    txPowerDbm: base.txPowerDbm,
    antennaGainDbd: base.antennaGainDbd,
    antennaGainDbi: base.antennaGainDbi,
    antennaHeightM: base.antennaHeightM,
    antennaPattern: base.antennaPattern,
    azimuthDeg: base.azimuthDeg,
    feedlineType: base.feedlineType,
    feedlineLengthM: base.feedlineLengthM,
    feedlineLossDb: base.feedlineLossDb,
    connectorLossDb: base.connectorLossDb,
    erpDbm: base.erpDbm,
    erpWatts: base.erpWatts,
    eirpDbm: base.eirpDbm,
    eirpWatts: base.eirpWatts,
    radioHorizonKm: base.radioHorizonKm,
    tiers,
  };
}

/**
 * Single knife-edge diffraction loss (ITU-R P.526 approximation) in dB.
 */
export function knifeEdgeDiffractionLossDb(v: number): number {
  if (v <= -0.78) return 0;
  return 6.9 + 20 * Math.log10(Math.sqrt((v - 0.1) * (v - 0.1) + 1) + v - 0.1);
}
