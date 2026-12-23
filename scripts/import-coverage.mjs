/**
 * Import Radio Mobile .zip coverage archives into public/coverage/.
 *
 * Usage:
 *   1. Drop one or more Radio Mobile .zip files into ./coverage-zips/
 *   2. Run: npm run import:coverage
 *
 * Each .zip is expected to contain a .kml with <GroundOverlay>/<LatLonBox>
 * and its referenced .png image. The callsign is inferred from the KML
 * <Folder><name> or <Placemark><name>, or falls back to the zip filename.
 */

import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";

const ROOT = process.cwd();
const INPUT_DIR = path.join(ROOT, "coverage-zips");
const OUTPUT_DIR = path.join(ROOT, "public", "coverage");
const INDEX_PATH = path.join(OUTPUT_DIR, "index.json");

function extractTag(xml, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i");
  const m = xml.match(re);
  return m ? m[1].trim() : "";
}

function inferCallsign(kml, fallbackName) {
  const placemark = extractTag(kml, "Placemark");
  const folderName = extractTag(kml, "name");
  const candidateText = `${extractTag(placemark, "name")} ${folderName}`;
  // Match Thai amateur radio callsign pattern (e.g., HS9SIC, E25BA, HS0AC-L)
  const match = candidateText.match(/\b((?:HS|E2)[0-9][A-Z]{2,3}(?:-[A-Z0-9]{1,2})?)\b/i);
  if (match) return match[1].toUpperCase();
  return fallbackName.replace(/\.zip$/i, "").toUpperCase();
}

function unzipToTemp(zipPath, tempDir) {
  if (process.platform === "win32") {
    execFileSync("powershell", [
      "-NoProfile",
      "-Command",
      `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${tempDir.replace(/'/g, "''")}' -Force`,
    ]);
  } else {
    execFileSync("unzip", ["-o", "-q", zipPath, "-d", tempDir]);
  }
}

function main() {
  if (!fs.existsSync(INPUT_DIR)) {
    fs.mkdirSync(INPUT_DIR, { recursive: true });
    console.log(`Created ${INPUT_DIR}. Drop Radio Mobile .zip files there and re-run.`);
    return;
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const existingIndex = fs.existsSync(INDEX_PATH)
    ? JSON.parse(fs.readFileSync(INDEX_PATH, "utf-8"))
    : {};

  const zipFiles = fs.readdirSync(INPUT_DIR).filter((f) => f.toLowerCase().endsWith(".zip"));
  if (zipFiles.length === 0) {
    console.log(`No .zip files found in ${INPUT_DIR}.`);
    return;
  }

  let imported = 0;
  for (const zipFile of zipFiles) {
    const zipPath = path.join(INPUT_DIR, zipFile);
    const tempDir = fs.mkdtempSync(path.join(OUTPUT_DIR, ".tmp-"));
    try {
      unzipToTemp(zipPath, tempDir);
      const files = fs.readdirSync(tempDir);
      const kmlFile = files.find((f) => f.toLowerCase().endsWith(".kml"));
      if (!kmlFile) {
        console.warn(`Skipping ${zipFile}: no .kml file found.`);
        continue;
      }

      const kml = fs.readFileSync(path.join(tempDir, kmlFile), "utf-8");
      const overlay = extractTag(kml, "GroundOverlay");
      const href = extractTag(overlay, "href");
      const box = extractTag(overlay, "LatLonBox");
      const north = Number(extractTag(box, "north"));
      const south = Number(extractTag(box, "south"));
      const east = Number(extractTag(box, "east"));
      const west = Number(extractTag(box, "west"));

      if (!href || ![north, south, east, west].every(Number.isFinite)) {
        console.warn(`Skipping ${zipFile}: invalid GroundOverlay or LatLonBox.`);
        continue;
      }

      const srcImg = path.join(tempDir, href);
      if (!fs.existsSync(srcImg)) {
        console.warn(`Skipping ${zipFile}: referenced image ${href} not found.`);
        continue;
      }

      const callsign = inferCallsign(kml, zipFile);
      const ext = path.extname(href) || ".png";
      const outImgName = `${callsign}${ext}`;
      fs.copyFileSync(srcImg, path.join(OUTPUT_DIR, outImgName));

      const description = extractTag(overlay, "description")
        .replace(/\r?\n/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const title = extractTag(kml, "name");

      existingIndex[callsign] = {
        imageUrl: `/coverage/${outImgName}`,
        bounds: { north, south, east, west },
        ...(title ? { title } : {}),
        ...(description ? { description } : {}),
      };

      console.log(`Imported ${callsign} -> /coverage/${outImgName}`);
      imported++;
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }

  fs.writeFileSync(INDEX_PATH, JSON.stringify(existingIndex, null, 2) + "\n", "utf-8");
  console.log(`Done. Imported ${imported} coverage map(s) into public/coverage/index.json.`);
}

main();
