import { NextRequest, NextResponse } from "next/server";
import {
  getAllThaiProvinces,
  lookupThaiPostalCode,
} from "@/data/thai-address";
import { normalizeProvince } from "@/domain/thailand-regions";

export const dynamic = "force-dynamic";

interface ReverseGeoResult {
  province: string;
  district: string;
  subdistrict: string;
  postalCode: string;
}

const geoCache = new Map<string, { data: ReverseGeoResult; expiresAt: number }>();
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 min

function stripThaiPrefix(raw: string, prefixes: string[]): string {
  let s = raw.trim();
  for (const p of prefixes) {
    if (s.startsWith(p)) {
      s = s.slice(p.length).trim();
    }
  }
  return s;
}

function matchOfficialProvince(
  candidates: (string | undefined)[],
  postalCode: string,
): string {
  const official = getAllThaiProvinces();
  const officialSet = new Set(official);

  for (const raw of candidates) {
    if (!raw) continue;
    const cleaned = normalizeProvince(
      stripThaiPrefix(raw, ["จังหวัด", "จ.", "Province of ", "Changwat "]),
    );
    if (officialSet.has(cleaned)) return cleaned;
    // Partial match (e.g. "ชลบุรี" inside "จังหวัดชลบุรี")
    const found = official.find((p) => raw.includes(p));
    if (found) return found;
  }

  // Fallback to local 5-digit Thai postal index
  if (/^\d{5}$/.test(postalCode)) {
    const matches = lookupThaiPostalCode(postalCode);
    if (matches.length > 0 && officialSet.has(matches[0].province)) {
      return matches[0].province;
    }
  }

  return "";
}

export async function GET(request: NextRequest) {
  const lat = Number(request.nextUrl.searchParams.get("lat"));
  const lng = Number(request.nextUrl.searchParams.get("lng"));

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < 5 ||
    lat > 21 ||
    lng < 97 ||
    lng > 106
  ) {
    return NextResponse.json(
      { ok: false, error: "พิกัดอยู่นอกเขตประเทศไทย" },
      { status: 400 },
    );
  }

  const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const cached = geoCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({ ok: true, ...cached.data });
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat.toFixed(6),
    )}&lon=${encodeURIComponent(lng.toFixed(6))}&accept-language=th&addressdetails=1&zoom=14`;

    const res = await fetch(url, {
      headers: {
        "User-Agent": "GatewayMap-AR01/1.0 (https://gateway.myham.club)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) {
      return NextResponse.json({
        ok: false,
        province: "",
        district: "",
        subdistrict: "",
        postalCode: "",
      });
    }

    const json = (await res.json()) as {
      address?: Record<string, string | undefined>;
    };
    const addr = json.address ?? {};

    const rawPostal = (addr.postcode ?? "").replace(/\D/g, "").slice(0, 5);
    const province = matchOfficialProvince(
      [addr.province, addr.state, addr.city, addr.region],
      rawPostal,
    );

    const district = stripThaiPrefix(
      addr.county || addr.city_district || addr.municipality || addr.town || "",
      ["อำเภอ", "อ.", "เขต"],
    );
    const subdistrict = stripThaiPrefix(
      addr.suburb || addr.village || addr.quarter || addr.neighbourhood || "",
      ["ตำบล", "ต.", "แขวง"],
    );

    const data: ReverseGeoResult = {
      province,
      district,
      subdistrict,
      postalCode: /^\d{5}$/.test(rawPostal) ? rawPostal : "",
    };

    if (geoCache.size > 500) {
      geoCache.clear();
    }
    geoCache.set(cacheKey, { data, expiresAt: Date.now() + CACHE_TTL_MS });

    return NextResponse.json({ ok: true, ...data });
  } catch {
    return NextResponse.json({
      ok: false,
      province: "",
      district: "",
      subdistrict: "",
      postalCode: "",
    });
  }
}
