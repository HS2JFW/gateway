import type { PropagationEstimate } from "./rf-propagation";

export interface OsmStaticTile {
  x: number;
  y: number;
  leftPx: number;
  topPx: number;
  dataUri: string;
}

export interface OsmStaticMapData {
  width: number;
  height: number;
  zoom: number;
  topLeftWorldX: number;
  topLeftWorldY: number;
  centerPxX: number;
  centerPxY: number;
  metersPerPixel: number;
  tiles: OsmStaticTile[];
}

export function latLngToWorldPx(
  lat: number,
  lng: number,
  zoom: number,
): { x: number; y: number } {
  const scale = 256 * Math.pow(2, zoom);
  const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const latRad = (clampedLat * Math.PI) / 180;
  const x = ((lng + 180) / 360) * scale;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) *
    scale;
  return { x, y };
}

export function metersPerPixelAtLat(lat: number, zoom: number): number {
  const latRad = (lat * Math.PI) / 180;
  return (156543.03392 * Math.cos(latRad)) / Math.pow(2, zoom);
}

export function chooseZoomForRadiusKm(
  lat: number,
  maxRadiusKm: number,
  width: number,
  height: number,
): number {
  const safeRadiusKm = Math.max(2, maxRadiusKm);
  const minDim = Math.min(width, height);
  const targetMpp = (safeRadiusKm * 2.5 * 1000) / minDim;
  const latRad = (lat * Math.PI) / 180;
  const rawZoom = Math.floor(
    Math.log2((156543.03392 * Math.cos(latRad)) / targetMpp),
  );
  return Math.max(6, Math.min(15, rawZoom));
}

/**
 * Fetches OpenStreetMap raster tiles around a station's PropagationEstimate
 * and embeds them as base64 data URIs for crisp Headless Chromium PDF rendering.
 * Returns null gracefully if tiles cannot be fetched so the caller falls back to Polar Grid.
 */
export async function fetchOsmStaticMapForPropagation(
  est: PropagationEstimate,
  width = 580,
  height = 300,
): Promise<OsmStaticMapData | null> {
  if (!est.valid || est.tiers.length === 0) return null;

  const maxRadiusKm = Math.max(5, est.tiers[0]?.maxRadiusKm ?? 20);
  const zoom = chooseZoomForRadiusKm(est.latitude, maxRadiusKm, width, height);
  const center = latLngToWorldPx(est.latitude, est.longitude, zoom);
  const topLeftWorldX = center.x - width / 2;
  const topLeftWorldY = center.y - height / 2;
  const maxTileIdx = Math.pow(2, zoom) - 1;

  const minTx = Math.floor(topLeftWorldX / 256);
  const maxTx = Math.floor((topLeftWorldX + width) / 256);
  const minTy = Math.max(0, Math.floor(topLeftWorldY / 256));
  const maxTy = Math.min(maxTileIdx, Math.floor((topLeftWorldY + height) / 256));

  const requests: { tx: number; ty: number; wrappedTx: number }[] = [];
  const totalTiles = Math.pow(2, zoom);
  for (let tx = minTx; tx <= maxTx; tx++) {
    for (let ty = minTy; ty <= maxTy; ty++) {
      const wrappedTx = ((tx % totalTiles) + totalTiles) % totalTiles;
      requests.push({ tx, ty, wrappedTx });
    }
  }

  // Safety cap so we never fetch an excessive number of tiles
  if (requests.length === 0 || requests.length > 20) return null;

  const fetched = await Promise.all(
    requests.map(async ({ tx, ty, wrappedTx }): Promise<OsmStaticTile | null> => {
      const url = `https://tile.openstreetmap.org/${zoom}/${wrappedTx}/${ty}.png`;
      try {
        const res = await fetch(url, {
          headers: {
            "User-Agent": "GatewayMap-AR01-PDF/1.0 (https://gateway.myham.club)",
            Accept: "image/png,image/*;q=0.8",
          },
          signal: AbortSignal.timeout(3500),
        });
        if (!res.ok) return null;
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 100) return null;
        return {
          x: tx,
          y: ty,
          leftPx: Math.round(tx * 256 - topLeftWorldX),
          topPx: Math.round(ty * 256 - topLeftWorldY),
          dataUri: `data:image/png;base64,${buf.toString("base64")}`,
        };
      } catch {
        return null;
      }
    }),
  );

  const tiles = fetched.filter((t): t is OsmStaticTile => t !== null);
  // Require at least half the tiles to succeed; otherwise fall back cleanly to Polar Grid
  if (tiles.length < Math.ceil(requests.length / 2)) {
    return null;
  }

  return {
    width,
    height,
    zoom,
    topLeftWorldX,
    topLeftWorldY,
    centerPxX: width / 2,
    centerPxY: height / 2,
    metersPerPixel: metersPerPixelAtLat(est.latitude, zoom),
    tiles,
  };
}
