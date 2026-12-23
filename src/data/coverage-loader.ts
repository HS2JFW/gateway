import fs from "fs";
import path from "path";
import type { CoverageOverlay } from "@/domain/types";

type CoverageIndex = Record<string, CoverageOverlay>;

let cachedIndex: CoverageIndex | null = null;
let cachedMtimeMs = 0;

export function loadCoverageIndex(): CoverageIndex {
  const indexPath = path.join(process.cwd(), "public", "coverage", "index.json");
  try {
    const stat = fs.statSync(indexPath);
    if (cachedIndex && stat.mtimeMs === cachedMtimeMs) {
      return cachedIndex;
    }
    const raw = fs.readFileSync(indexPath, "utf-8");
    const parsed = JSON.parse(raw) as CoverageIndex;
    const normalized: CoverageIndex = {};
    for (const [key, value] of Object.entries(parsed)) {
      normalized[key.trim().toUpperCase()] = value;
    }
    cachedIndex = normalized;
    cachedMtimeMs = stat.mtimeMs;
    return normalized;
  } catch {
    return {};
  }
}

export function findCoverageForCallsign(
  callsign: string,
  index: CoverageIndex,
): CoverageOverlay | null {
  const clean = callsign.trim().toUpperCase();
  if (!clean) return null;
  if (index[clean]) return index[clean];

  // Fallback: match base callsign without SSID suffix (e.g. HS9SIC-L -> HS9SIC)
  const base = clean.split("-")[0];
  if (base && index[base]) return index[base];

  return null;
}
