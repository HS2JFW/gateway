import { NextRequest, NextResponse } from "next/server";
import type { Ar01FormPayload } from "@/domain/ar01-types";
import {
  antennaPatternOffsetDb,
  computeAnalyticalPropagation,
  destinationPoint,
  knifeEdgeDiffractionLossDb,
  okumuraHataPathLossDb,
  SIGNAL_TIER_SPECS,
  type PropagationEstimate,
  type PropagationTier,
} from "@/domain/rf-propagation";

export const dynamic = "force-dynamic";

const RADIALS = 36;
const RINGS = 10;
const RX_HEIGHT_M = 1.5;
const EFFECTIVE_EARTH_RADIUS_M = 6_371_000 * (4 / 3); // k = 4/3 standard refraction

async function fetchElevationsBatch(
  coords: { lat: number; lng: number }[],
): Promise<number[]> {
  const chunkSize = 90;
  const results: number[] = [];

  const chunks: { lat: number; lng: number }[][] = [];
  for (let i = 0; i < coords.length; i += chunkSize) {
    chunks.push(coords.slice(i, i + chunkSize));
  }

  const fetched = await Promise.all(
    chunks.map(async (chunk) => {
      const lats = chunk.map((c) => c.lat.toFixed(4)).join(",");
      const lngs = chunk.map((c) => c.lng.toFixed(4)).join(",");
      const url = `https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lngs}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`Elevation API HTTP ${res.status}`);
      const data = (await res.json()) as { elevation?: number[] };
      if (!Array.isArray(data.elevation) || data.elevation.length !== chunk.length) {
        throw new Error("Invalid elevation response");
      }
      return data.elevation;
    }),
  );

  for (const part of fetched) {
    results.push(...part);
  }
  return results;
}

export async function POST(request: NextRequest) {
  let payload: Ar01FormPayload;
  try {
    payload = (await request.json()) as Ar01FormPayload;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const analytical = computeAnalyticalPropagation(payload);
  if (!analytical.valid) {
    return NextResponse.json(analytical);
  }

  try {
    const maxEvalKm = Math.min(
      65,
      Math.max(12, (analytical.tiers[0]?.maxRadiusKm ?? 25) * 1.15),
    );
    const stepKm = maxEvalKm / RINGS;

    // Index 0 = TX site, followed by RADIALS * RINGS sample points
    const sampleCoords: { lat: number; lng: number }[] = [
      { lat: analytical.latitude, lng: analytical.longitude },
    ];
    for (let r = 0; r < RADIALS; r++) {
      const bearing = (r * 360) / RADIALS;
      for (let k = 1; k <= RINGS; k++) {
        const [lng, lat] = destinationPoint(
          analytical.latitude,
          analytical.longitude,
          bearing,
          k * stepKm,
        );
        sampleCoords.push({ lat, lng });
      }
    }

    const elevations = await fetchElevationsBatch(sampleCoords);
    const txGroundElevM = elevations[0] ?? 0;
    const txAbsHeightM = txGroundElevM + analytical.antennaHeightM;
    const wavelengthM = 300 / Math.max(28, analytical.frequencyMhz);

    // For each radial and each ring, compute received signal strength (dBm)
    // combining Okumura-Hata + ITU-R P.526 Knife-Edge Diffraction from worst hill
    const radialRxDbm: number[][] = [];
    for (let r = 0; r < RADIALS; r++) {
      const bearing = (r * 360) / RADIALS;
      const patternOffset = antennaPatternOffsetDb(
        analytical.antennaPattern,
        bearing - analytical.azimuthDeg,
      );
      const profileElevs: number[] = [];
      const rxProfile: number[] = [];

      for (let k = 1; k <= RINGS; k++) {
        const idx = 1 + r * RINGS + (k - 1);
        const rxGroundElevM = elevations[idx] ?? txGroundElevM;
        profileElevs.push(rxGroundElevM);

        const dTotalM = k * stepKm * 1000;
        const rxAbsHeightM = rxGroundElevM + RX_HEIGHT_M;

        // Find dominant Fresnel obstruction along intermediate points
        let maxV = -5;
        for (let m = 0; m < k - 1; m++) {
          const d1 = (m + 1) * stepKm * 1000;
          const d2 = dTotalM - d1;
          const losHeight =
            txAbsHeightM + ((rxAbsHeightM - txAbsHeightM) * d1) / dTotalM;
          const earthBulge = (d1 * d2) / (2 * EFFECTIVE_EARTH_RADIUS_M);
          const clearanceObstruction = profileElevs[m] + earthBulge - losHeight;
          const v =
            clearanceObstruction *
            Math.sqrt((2 * dTotalM) / (wavelengthM * d1 * d2));
          if (v > maxV) maxV = v;
        }

        const diffractionLoss = knifeEdgeDiffractionLossDb(maxV);
        const baseLoss = okumuraHataPathLossDb(
          analytical.frequencyMhz,
          analytical.antennaHeightM,
          RX_HEIGHT_M,
          k * stepKm,
        );
        const rxDbm =
          analytical.eirpDbm + patternOffset - baseLoss - diffractionLoss;
        rxProfile.push(rxDbm);
      }
      radialRxDbm.push(rxProfile);
    }

    // Build 3-tier terrain-adjusted coverage polygons
    const tiers: PropagationTier[] = SIGNAL_TIER_SPECS.map((spec) => {
      const ring: [number, number][] = [];
      let maxR = 0;

      for (let r = 0; r < RADIALS; r++) {
        const bearing = (r * 360) / RADIALS;
        const profile = radialRxDbm[r];
        let reachKm = stepKm * 0.4;

        for (let k = 0; k < RINGS; k++) {
          if (profile[k] >= spec.thresholdDbm) {
            reachKm = (k + 1) * stepKm;
          } else {
            // Interpolate boundary between k-1 and k
            if (k > 0 && profile[k - 1] >= spec.thresholdDbm) {
              const frac =
                (profile[k - 1] - spec.thresholdDbm) /
                Math.max(0.1, profile[k - 1] - profile[k]);
              reachKm = (k + Math.max(0, Math.min(1, frac))) * stepKm;
            }
            break;
          }
        }

        if (reachKm > maxR) maxR = reachKm;
        ring.push(
          destinationPoint(
            analytical.latitude,
            analytical.longitude,
            bearing,
            reachKm,
          ),
        );
      }
      ring.push(ring[0]);

      return {
        ...spec,
        maxRadiusKm: Number(maxR.toFixed(1)),
        polygon: ring,
      };
    });

    const result: PropagationEstimate = {
      ...analytical,
      mode: "terrain_srtm",
      tiers,
    };

    return NextResponse.json(result);
  } catch (err) {
    console.warn("[/api/propagation/terrain] Fallback to analytical:", err);
    return NextResponse.json({
      ...analytical,
      reason:
        "ไม่สามารถเชื่อมต่อข้อมูลความสูงภูมิประเทศ (SRTM) ได้ชั่วคราว — แสดงผลแบบจำลอง Analytical แทน",
    });
  }
}
