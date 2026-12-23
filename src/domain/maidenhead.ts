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
 * Converts latitude & longitude into a 6-character Maidenhead / IARU Grid Locator
 * (e.g., 13.7563, 100.5018 -> "OK03GS").
 */
export function latLngToMaidenhead(lat: number, lng: number): string | null {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat >= 90 ||
    lng < -180 ||
    lng >= 180
  ) {
    return null;
  }

  const adjLng = lng + 180;
  const adjLat = lat + 90;

  const fieldLng = Math.floor(adjLng / 20);
  const fieldLat = Math.floor(adjLat / 10);

  const remLng1 = adjLng - fieldLng * 20;
  const remLat1 = adjLat - fieldLat * 10;

  const squareLng = Math.floor(remLng1 / 2);
  const squareLat = Math.floor(remLat1 / 1);

  const remLng2 = remLng1 - squareLng * 2;
  const remLat2 = remLat1 - squareLat * 1;

  const subLng = Math.floor(remLng2 * 12);
  const subLat = Math.floor(remLat2 * 24);

  return (
    String.fromCharCode(65 + fieldLng) +
    String.fromCharCode(65 + fieldLat) +
    String(squareLng) +
    String(squareLat) +
    String.fromCharCode(65 + Math.min(23, Math.max(0, subLng))) +
    String.fromCharCode(65 + Math.min(23, Math.max(0, subLat)))
  );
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
