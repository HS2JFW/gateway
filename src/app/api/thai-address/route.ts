import { NextRequest, NextResponse } from "next/server";
import {
  getAllThaiProvinces,
  lookupThaiPostalCode,
} from "@/data/thai-address";

export async function GET(request: NextRequest) {
  const zip = request.nextUrl.searchParams.get("zip")?.trim();
  if (zip !== undefined && zip !== "") {
    const matches = lookupThaiPostalCode(zip);
    return NextResponse.json(
      { zip, matches },
      { headers: { "Cache-Control": "public, max-age=86400" } },
    );
  }

  return NextResponse.json(
    { provinces: getAllThaiProvinces() },
    { headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
