import { NextResponse } from "next/server";
import { getGatewayDataset } from "@/data/sheets-repository";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const dataset = await getGatewayDataset();
    return NextResponse.json(dataset, {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    console.error("[GET /api/stations] Error:", error);
    return NextResponse.json(
      {
        error: "ไม่สามารถโหลดข้อมูลสถานีเชื่อมโยงได้ในขณะนี้",
      },
      { status: 503 },
    );
  }
}
