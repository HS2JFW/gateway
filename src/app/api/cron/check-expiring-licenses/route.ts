import { NextRequest, NextResponse } from "next/server";
import { runLicenseExpiryCheck } from "@/data/license-expiry-service";
import { getCurrentSessionUser } from "@/data/session";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const secret = process.env.REVALIDATE_SECRET?.trim();
  const authHeader = request.headers.get("authorization") || "";
  const querySecret = request.nextUrl.searchParams.get("secret") || "";

  const hasValidSecret =
    Boolean(secret) &&
    (authHeader === `Bearer ${secret}` || querySecret === secret);

  if (!hasValidSecret) {
    const user = await getCurrentSessionUser();
    if (!user || user.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const result = await runLicenseExpiryCheck();
  return NextResponse.json({ ok: true, ...result });
}
