/**
 * Maidenhead Grid Square Locator conversion and geospatial helpers.
 */

export interface Coordinates {
  lat: number;
  lng: number;
}

// Bounding box covering Thailand with a small buffer
const THAILAND_BOUNDS = {
  minLat: 5.4,
  maxLat: 20.6,
  minLng: 97.2,
  maxLng: 105.8,
};

export function isWithinThailand(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= THAILAND_BOUNDS.minLat &&
    lat <= THAILAND_BOUNDS.maxLat &&
    lng >= THAILAND_BOUNDS.minLng &&
    lng <= THAILAND_BOUNDS.maxLng
  );
}

/**
 * Converts a 4-character or 6-character Maidenhead Grid Locator (e.g., "OK09AT")
 * into the center latitude and longitude of that grid square.
 */
export function maidenheadToLatLng(locator: string): Coordinates | null {
  const clean = locator.trim().toUpperCase();
  if (!/^[A-R]{2}[0-9]{2}([A-X]{2})?$/.test(clean)) {
    return null;
  }

  const fieldLng = (clean.charCodeAt(0) - 65) * 20;
  const fieldLat = (clean.charCodeAt(1) - 65) * 10;

  const squareLng = Number(clean[2]) * 2;
  const squareLat = Number(clean[3]) * 1;

  let lng = fieldLng + squareLng - 180;
  let lat = fieldLat + squareLat - 90;

  if (clean.length === 6) {
    const subLng = (clean.charCodeAt(4) - 65) * (2 / 24);
    const subLat = (clean.charCodeAt(5) - 65) * (1 / 24);
    // Center of 6-character subsquare
    lng += subLng + 1 / 24;
    lat += subLat + 0.5 / 24;
  } else {
    // Center of 4-character square
    lng += 1;
    lat += 0.5;
  }

  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  };
}

/**
 * Great-circle distance in kilometers using the Haversine formula.
 */
export function haversineKm(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return R * c;
}
