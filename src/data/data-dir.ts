import fs from "fs";
import path from "path";

export function getDataDir(): string {
  return process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data");
}

export function getCoverageDataDir(): string {
  return path.join(getDataDir(), "coverage");
}

export function getLicensesDataDir(): string {
  return path.join(getDataDir(), "licenses");
}

export function getAssociationAssetsDataDir(): string {
  return path.join(getDataDir(), "association-assets");
}

export function ensureDataDir(): string {
  const dir = getDataDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function ensureCoverageDataDir(): string {
  const dir = getCoverageDataDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function ensureLicensesDataDir(): string {
  const dir = getLicensesDataDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function ensureAssociationAssetsDataDir(): string {
  const dir = getAssociationAssetsDataDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}
