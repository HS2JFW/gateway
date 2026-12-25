import crypto from "crypto";
import type { GatewayStation } from "./types";

/**
 * Computes a deterministic, naturally varied circle radius (65%–150% of baseRadiusKm)
 * per station so coverage circles on the map vary organically instead of looking identical.
 */
export function computeVariedRadiusKm(
  seed: string,
  baseRadiusKm: number,
): number {
  const safeBase = Math.max(2, Math.min(25, Number(baseRadiusKm) || 4.5));
  const hash = crypto.createHash("sha256").update(`zone-radius:${seed}`).digest();
  const norm = hash.readUInt16BE(0) / 65535; // 0..1
  const factor = 0.65 + norm * 0.85; // 0.65x .. 1.50x
  return Number(Math.max(1.5, Math.min(30, safeBase * factor)).toFixed(1));
}

/**
 * Applies PDPA map display settings to public station records:
 * - Keeps the station's Lat/Long as the circle center (no coordinate jitter).
 * - Assigns a deterministic varied radius per station (smaller and larger circles).
 * - Marks `locationMasked = true` so the map renders coverage zones instead of pinpoint dots
 *   and the Detail Drawer hides raw Lat/Long numbers and Google Maps links.
 */
export function applyPdpaLocationPrivacy(
  stations: GatewayStation[],
  blurRadiusKm = 4.5,
): GatewayStation[] {
  return stations.map((s) => {
    const seed = s.id || s.callsign;
    const variedRadius = computeVariedRadiusKm(seed, blurRadiusKm);
    return {
      ...s,
      locationMasked: true,
      privacyRadiusKm: variedRadius,
    };
  });
}
