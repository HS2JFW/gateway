import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/data/admin-auth";
import { getGatewayDataset } from "@/data/sheets-repository";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const dataset = await getGatewayDataset({ includeHiddenColumns: true });
    return NextResponse.json(dataset, {
      headers: {
        "Cache-Control": "no-store",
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
