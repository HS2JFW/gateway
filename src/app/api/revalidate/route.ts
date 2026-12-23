import { NextRequest, NextResponse } from "next/server";
import {
  getGatewayDataset,
  invalidateGatewayCache,
} from "@/data/sheets-repository";

export const dynamic = "force-dynamic";

async function handleRevalidate(request: NextRequest) {
  const configuredSecret = process.env.REVALIDATE_SECRET?.trim();
  const providedSecret =
    request.nextUrl.searchParams.get("secret") ??
    request.headers.get("x-revalidate-secret");

  if (!configuredSecret) {
    return NextResponse.json(
      { error: "REVALIDATE_SECRET is not configured on the server." },
      { status: 500 },
    );
  }

  if (!providedSecret || providedSecret !== configuredSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    invalidateGatewayCache();
    const fresh = await getGatewayDataset({ forceRefresh: true });
    return NextResponse.json({
      revalidated: true,
      source: fresh.source,
      stationCount: fresh.stations.length,
      fetchedAt: fresh.fetchedAt,
    });
  } catch (error) {
    console.error("[/api/revalidate] Failed:", error);
    return NextResponse.json(
      { error: "Revalidation failed while reading Google Sheets." },
      { status: 502 },
    );
  }
}

export async function POST(request: NextRequest) {
  return handleRevalidate(request);
}

export async function GET(request: NextRequest) {
  return handleRevalidate(request);
}
