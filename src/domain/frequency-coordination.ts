import {
  AR01_ANALOG_FREQUENCIES,
  AR01_DIGITAL_FREQUENCIES,
  AR01_FREQUENCY_OPTIONS,
  type GatewayFrequencyOption,
} from "./ar01-frequencies";
import type { StationTypeOption } from "./ar01-types";
import { haversineKm } from "./maidenhead";

export interface ExistingStationRef {
  callsign: string;
  province: string;
  frequencyMhz: number;
  latitude: number;
  longitude: number;
  source: "sheet" | "application";
  status: string;
}

export type CoordinationVerdict = "recommended" | "caution" | "conflict";

export interface NearestInterferer {
  callsign: string;
  province: string;
  frequencyMhz: number;
  distanceKm: number;
  source: "sheet" | "application";
  deltaKhz: number;
}

export interface ChannelEvaluation {
  option: GatewayFrequencyOption;
  frequencyMhz: number;
  verdict: CoordinationVerdict;
  nearestCoChannel: NearestInterferer | null;
  nearestAdjacent: NearestInterferer | null;
  coChannelCountWithinLimit: number;
  adjacentCountWithinLimit: number;
  summary: string;
}

export interface FrequencyCoordinationResult {
  latitude: number;
  longitude: number;
  stationType: StationTypeOption;
  coChannelMinKm: number;
  adjacentChannelMinKm: number;
  referenceStationCount: number;
  evaluations: ChannelEvaluation[];
}

const CO_CHANNEL_TOLERANCE_MHZ = 0.003; // ±3 kHz = same 12.5 kHz channel
const ADJACENT_CHANNEL_MAX_MHZ = 0.015; // ±12.5 kHz adjacent channel (with small tolerance)

export function extractFrequencyMhz(raw: string): number | null {
  const m = raw.match(/(\d{2,4}\.\d{2,5})/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

export function isInactiveStationStatus(status: string): boolean {
  const s = status.trim().toLowerCase();
  return (
    s.includes("off") ||
    s.includes("inactive") ||
    s.includes("cancel") ||
    s.includes("ปิด") ||
    s.includes("ยกเลิก")
  );
}

export function getCandidateChannelsForStationType(
  stationType: StationTypeOption,
): GatewayFrequencyOption[] {
  if (stationType === "echolink" || stationType === "allstarlink") {
    return AR01_ANALOG_FREQUENCIES;
  }
  if (
    stationType === "dstar" ||
    stationType === "dmr" ||
    stationType === "wires"
  ) {
    return AR01_DIGITAL_FREQUENCIES;
  }
  return AR01_FREQUENCY_OPTIONS;
}

/**
 * Evaluates and ranks candidate V74-V89 channels for a proposed station location
 * against existing active stations and active AR-01 applications.
 */
export function evaluateFrequencyCoordination(input: {
  latitude: number;
  longitude: number;
  stationType: StationTypeOption;
  existingStations: ExistingStationRef[];
  coChannelMinKm?: number;
  adjacentChannelMinKm?: number;
}): FrequencyCoordinationResult {
  const coMinKm = input.coChannelMinKm ?? 80;
  const adjMinKm = input.adjacentChannelMinKm ?? 15;
  const candidates = getCandidateChannelsForStationType(input.stationType);
  const target = { lat: input.latitude, lng: input.longitude };

  const evaluations: ChannelEvaluation[] = candidates.map((option) => {
    const freqMhz = extractFrequencyMhz(option.value) ?? 145.75;
    let nearestCo: NearestInterferer | null = null;
    let nearestAdj: NearestInterferer | null = null;
    let coCount = 0;
    let adjCount = 0;

    for (const st of input.existingStations) {
      const deltaMhz = Math.abs(st.frequencyMhz - freqMhz);
      if (deltaMhz > ADJACENT_CHANNEL_MAX_MHZ) continue;

      const distKm = Number(
        haversineKm(target, { lat: st.latitude, lng: st.longitude }).toFixed(1),
      );
      const deltaKhz = Number((deltaMhz * 1000).toFixed(1));

      if (deltaMhz <= CO_CHANNEL_TOLERANCE_MHZ) {
        if (distKm < coMinKm) coCount++;
        if (!nearestCo || distKm < nearestCo.distanceKm) {
          nearestCo = {
            callsign: st.callsign,
            province: st.province,
            frequencyMhz: st.frequencyMhz,
            distanceKm: distKm,
            source: st.source,
            deltaKhz,
          };
        }
      } else {
        if (distKm < adjMinKm) adjCount++;
        if (!nearestAdj || distKm < nearestAdj.distanceKm) {
          nearestAdj = {
            callsign: st.callsign,
            province: st.province,
            frequencyMhz: st.frequencyMhz,
            distanceKm: distKm,
            source: st.source,
            deltaKhz,
          };
        }
      }
    }

    let verdict: CoordinationVerdict = "recommended";
    let summary = "ปลอดภัย — ไม่พบสถานีใช้ช่องเดียวกันในระยะรบกวน";

    if (coCount > 0 && nearestCo) {
      verdict = "conflict";
      summary = `เสี่ยงรบกวน (Co-channel): ใกล้ ${nearestCo.callsign} (${nearestCo.province}) เพียง ${nearestCo.distanceKm} กม.`;
    } else if (adjCount > 0 && nearestAdj) {
      verdict = "caution";
      summary = `ควรระวัง (ช่องข้างเคียง ±12.5 kHz): ใกล้ ${nearestAdj.callsign} (${nearestAdj.province}) ${nearestAdj.distanceKm} กม.`;
    } else if (nearestCo) {
      summary = `ปลอดภัย — สถานีช่องเดียวกันใกล้สุดคือ ${nearestCo.callsign} (${nearestCo.province}) ห่าง ${nearestCo.distanceKm} กม.`;
    }

    return {
      option,
      frequencyMhz: freqMhz,
      verdict,
      nearestCoChannel: nearestCo,
      nearestAdjacent: nearestAdj,
      coChannelCountWithinLimit: coCount,
      adjacentCountWithinLimit: adjCount,
      summary,
    };
  });

  // Sort: recommended first -> caution -> conflict; within same verdict, farthest co-channel distance first
  const verdictRank: Record<CoordinationVerdict, number> = {
    recommended: 0,
    caution: 1,
    conflict: 2,
  };

  evaluations.sort((a, b) => {
    const rDiff = verdictRank[a.verdict] - verdictRank[b.verdict];
    if (rDiff !== 0) return rDiff;
    const distA = a.nearestCoChannel?.distanceKm ?? Number.MAX_SAFE_INTEGER;
    const distB = b.nearestCoChannel?.distanceKm ?? Number.MAX_SAFE_INTEGER;
    if (distA !== distB) return distB - distA;
    const adjA = a.nearestAdjacent?.distanceKm ?? Number.MAX_SAFE_INTEGER;
    const adjB = b.nearestAdjacent?.distanceKm ?? Number.MAX_SAFE_INTEGER;
    return adjB - adjA;
  });

  return {
    latitude: input.latitude,
    longitude: input.longitude,
    stationType: input.stationType,
    coChannelMinKm: coMinKm,
    adjacentChannelMinKm: adjMinKm,
    referenceStationCount: input.existingStations.length,
    evaluations,
  };
}
