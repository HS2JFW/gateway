import crypto from "crypto";
import type { GatewayStation, StationPropagationTier } from "./types";

const EARTH_RADIUS_KM = 6371;

/**
 * Moves a coordinate by `distanceKm` along `bearingDeg` (0 = North, 90 = East).
 */
export function offsetLatLngByKm(
  lat: number,
  lng: number,
  distanceKm: number,
  bearingDeg: number,
): { lat: number; lng: number } {
  const radLat = (lat * Math.PI) / 180;
  const radLng = (lng * Math.PI) / 180;
  const radBearing = (bearingDeg * Math.PI) / 180;
  const angularDist = distanceKm / EARTH_RADIUS_KM;

  const newLat = Math.asin(
    Math.sin(radLat) * Math.cos(angularDist) +
      Math.cos(radLat) * Math.sin(angularDist) * Math.cos(radBearing),
  );
  const newLng =
    radLng +
    Math.atan2(
      Math.sin(radBearing) * Math.sin(angularDist) * Math.cos(radLat),
      Math.cos(angularDist) - Math.sin(radLat) * Math.sin(newLat),
    );

  return {
    lat: Number(((newLat * 180) / Math.PI).toFixed(5)),
    lng: Number(((newLng * 180) / Math.PI).toFixed(5)),
  };
}

/**
 * Deterministically offsets a station's true coordinate by 1.5–2.5 km (using SHA-256 of seed)
 * so the blurred zone stays stable across page loads while preventing reverse-geocoding
 * to the keeper's exact house/address (PDPA).
 */
export function computeDeterministicJitter(
  seed: string,
  lat: number,
  lng: number,
  minKm = 1.5,
  maxKm = 2.5,
): { lat: number; lng: number; dLat: number; dLng: number } {
  const hash = crypto.createHash("sha256").update(`pdpa-jitter:${seed}`).digest();
  const angleNorm = hash.readUInt16BE(0) / 65535;
  const distNorm = hash.readUInt16BE(2) / 65535;
  const bearingDeg = angleNorm * 360;
  const distanceKm = minKm + distNorm * Math.max(0, maxKm - minKm);
  const moved = offsetLatLngByKm(lat, lng, distanceKm, bearingDeg);
  return {
    lat: moved.lat,
    lng: moved.lng,
    dLat: moved.lat - lat,
    dLng: moved.lng - lng,
  };
}

/**
 * Generates a closed GeoJSON polygon ring ([lng, lat][]) for a circle of `radiusKm`.
 */
export function createCirclePolygon(
  centerLat: number,
  centerLng: number,
  radiusKm: number,
  steps = 40,
): [number, number][] {
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const bearing = (i / steps) * 360;
    const pt = offsetLatLngByKm(centerLat, centerLng, radiusKm, bearing);
    ring.push([pt.lng, pt.lat]);
  }
  return ring;
}

function shiftPropagationTiers(
  tiers: StationPropagationTier[],
  dLat: number,
  dLng: number,
): StationPropagationTier[] {
  return tiers.map((t) => ({
    ...t,
    polygon: t.polygon.map(([lng, lat]) => [
      Number((lng + dLng).toFixed(5)),
      Number((lat + dLat).toFixed(5)),
    ]),
  }));
}

/**
 * Server-side PDPA privacy transform for public station datasets.
 * Replaces exact station coordinates with deterministic jittered zone centers
 * so true Lat/Long is never transmitted to public browsers.
 */
export function applyPdpaLocationPrivacy(
  stations: GatewayStation[],
  blurRadiusKm = 4.5,
): GatewayStation[] {
  const safeRadius = Math.max(2, Math.min(25, Number(blurRadiusKm) || 4.5));
  // Keep jitter comfortably inside the blur circle so the real station remains inside the zone
  const maxJitterKm = Math.min(2.5, safeRadius * 0.55);
  const minJitterKm = Math.min(1.5, safeRadius * 0.3);

  return stations.map((s) => {
    if (s.latitude === null || s.longitude === null) {
      return {
        ...s,
        locationMasked: true,
        privacyRadiusKm: safeRadius,
        locatorLatitude: null,
        locatorLongitude: null,
      };
    }

    const seed = s.callsign || s.id;
    const jitter = computeDeterministicJitter(
      seed,
      s.latitude,
      s.longitude,
      minJitterKm,
      maxJitterKm,
    );

    // Shift propagation tiers by a smaller deterministic offset (~0.7 km) so even
    // symmetric omni contours cannot be reverse-centered to the exact house
    const propJitter = computeDeterministicJitter(
      `prop:${seed}`,
      s.latitude,
      s.longitude,
      0.4,
      0.9,
    );

    return {
      ...s,
      latitude: jitter.lat,
      longitude: jitter.lng,
      locatorLatitude: null,
      locatorLongitude: null,
      locationMasked: true,
      privacyRadiusKm: safeRadius,
      ...(s.propagationTiers && s.propagationTiers.length > 0
        ? {
            propagationTiers: shiftPropagationTiers(
              s.propagationTiers,
              propJitter.dLat,
              propJitter.dLng,
            ),
          }
        : {}),
    };
  });
}
