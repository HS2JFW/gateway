import AdmZip from "adm-zip";
import fs from "fs";
import path from "path";
import type { CoverageOverlay } from "@/domain/types";
import { ensureCoverageDataDir, getCoverageDataDir } from "./data-dir";

export type CoverageIndex = Record<string, CoverageOverlay>;

export interface CoverageListItem extends CoverageOverlay {
  callsign: string;
  source: "uploaded" | "bundled";
}

function readJsonIndex(filePath: string): CoverageIndex {
  try {
    if (!fs.existsSync(filePath)) return {};
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw) as CoverageIndex;
    const normalized: CoverageIndex = {};
    for (const [key, value] of Object.entries(parsed)) {
      const filename = path.basename(value.imageUrl);
      normalized[key.trim().toUpperCase()] = {
        ...value,
        imageUrl: `/api/coverage/${encodeURIComponent(filename)}`,
      };
    }
    return normalized;
  } catch {
    return {};
  }
}

function getBundledIndexPath(): string {
  return path.join(process.cwd(), "public", "coverage", "index.json");
}

function getUploadedIndexPath(): string {
  return path.join(getCoverageDataDir(), "index.json");
}

export function loadCoverageIndex(): CoverageIndex {
  const bundled = readJsonIndex(getBundledIndexPath());
  const uploaded = readJsonIndex(getUploadedIndexPath());
  return { ...bundled, ...uploaded };
}

export function listCoverageOverlays(): CoverageListItem[] {
  const bundled = readJsonIndex(getBundledIndexPath());
  const uploaded = readJsonIndex(getUploadedIndexPath());
  const allKeys = new Set([...Object.keys(bundled), ...Object.keys(uploaded)]);

  return Array.from(allKeys)
    .sort()
    .map((callsign) => {
      if (uploaded[callsign]) {
        return { callsign, ...uploaded[callsign], source: "uploaded" as const };
      }
      return { callsign, ...bundled[callsign], source: "bundled" as const };
    });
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

function extractXmlTag(xml: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i");
  const m = xml.match(re);
  return m ? m[1].trim() : "";
}

function inferCallsignFromKml(kml: string, fallbackFilename: string): string {
  const placemark = extractXmlTag(kml, "Placemark");
  const folderName = extractXmlTag(kml, "name");
  const candidate = `${extractXmlTag(placemark, "name")} ${folderName}`;
  const match = candidate.match(
    /\b((?:HS|E2)[0-9][A-Z]{2,3}(?:-[A-Z0-9]{1,2})?)\b/i,
  );
  if (match) return match[1].toUpperCase();
  return fallbackFilename
    .replace(/\.zip$/i, "")
    .replace(/[^A-Za-z0-9_-]/g, "")
    .toUpperCase();
}

export function importRadioMobileZipBuffer(
  zipBuffer: Buffer,
  originalFilename: string,
  overrideCallsign?: string,
): CoverageListItem {
  const zip = new AdmZip(zipBuffer);
  const entries = zip.getEntries();

  const kmlEntry = entries.find(
    (e) => !e.isDirectory && e.entryName.toLowerCase().endsWith(".kml"),
  );
  if (!kmlEntry) {
    throw new Error(`ไม่พบไฟล์ .kml ภายใน ${originalFilename}`);
  }

  const kml = kmlEntry.getData().toString("utf-8");
  const overlayXml = extractXmlTag(kml, "GroundOverlay");
  const href = extractXmlTag(overlayXml, "href");
  const boxXml = extractXmlTag(overlayXml, "LatLonBox");
  const north = Number(extractXmlTag(boxXml, "north"));
  const south = Number(extractXmlTag(boxXml, "south"));
  const east = Number(extractXmlTag(boxXml, "east"));
  const west = Number(extractXmlTag(boxXml, "west"));

  if (!href || ![north, south, east, west].every(Number.isFinite)) {
    throw new Error(
      `ไฟล์ .kml ใน ${originalFilename} ไม่มี <GroundOverlay> หรือ <LatLonBox> ที่ถูกต้อง`,
    );
  }

  const targetHrefBase = path.basename(href).toLowerCase();
  const imgEntry = entries.find(
    (e) =>
      !e.isDirectory &&
      path.basename(e.entryName).toLowerCase() === targetHrefBase,
  );
  if (!imgEntry) {
    throw new Error(`ไม่พบไฟล์ภาพ ${href} ที่อ้างอิงใน .kml`);
  }

  const callsign = (
    overrideCallsign?.trim() || inferCallsignFromKml(kml, originalFilename)
  )
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "");

  if (!callsign) {
    throw new Error(`ไม่สามารถระบุ Callsign จาก ${originalFilename} ได้`);
  }

  const ext = (path.extname(href) || ".png").toLowerCase();
  const safeExt = [".png", ".jpg", ".jpeg", ".webp"].includes(ext)
    ? ext
    : ".png";
  const outFilename = `${callsign}${safeExt}`;

  const dataCoverageDir = ensureCoverageDataDir();
  fs.writeFileSync(path.join(dataCoverageDir, outFilename), imgEntry.getData());

  const description = extractXmlTag(overlayXml, "description")
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const title = extractXmlTag(kml, "name");

  const indexPath = getUploadedIndexPath();
  const current = readJsonIndex(indexPath);
  const entry: CoverageOverlay = {
    imageUrl: `/api/coverage/${encodeURIComponent(outFilename)}`,
    bounds: { north, south, east, west },
    ...(title ? { title } : {}),
    ...(description ? { description } : {}),
  };
  current[callsign] = entry;
  fs.writeFileSync(indexPath, JSON.stringify(current, null, 2) + "\n", "utf-8");

  return {
    callsign,
    ...entry,
    source: "uploaded",
  };
}

export function deleteUploadedCoverage(callsign: string): boolean {
  const clean = callsign.trim().toUpperCase();
  const indexPath = getUploadedIndexPath();
  if (!fs.existsSync(indexPath)) return false;

  const current = readJsonIndex(indexPath);
  const existing = current[clean];
  if (!existing) return false;

  const filename = decodeURIComponent(path.basename(existing.imageUrl));
  const imgPath = path.join(getCoverageDataDir(), filename);
  if (fs.existsSync(imgPath)) {
    try {
      fs.unlinkSync(imgPath);
    } catch {
      // ignore unlink error
    }
  }

  delete current[clean];
  fs.writeFileSync(indexPath, JSON.stringify(current, null, 2) + "\n", "utf-8");
  return true;
}
