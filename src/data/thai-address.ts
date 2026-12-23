import postalIndex from "./thai-postal-index.json";

export interface ThaiAddressMatch {
  province: string;
  district: string;
  subdistrict: string;
}

interface PostalIndexFile {
  provinces: string[];
  byZip: Record<string, [string, string, string][]>;
}

const data = postalIndex as unknown as PostalIndexFile;

export function getAllThaiProvinces(): string[] {
  return data.provinces;
}

export function lookupThaiPostalCode(zip: string): ThaiAddressMatch[] {
  const clean = zip.trim();
  if (!/^\d{5}$/.test(clean)) return [];
  const entries = data.byZip[clean] ?? [];
  return entries.map(([province, district, subdistrict]) => ({
    province,
    district,
    subdistrict,
  }));
}
