import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/data/admin-auth";
import {
  getAdminSafeConfigView,
  saveAdminConfig,
  type AdminConfigUpdateInput,
} from "@/data/config-store";
import { invalidateGatewayCache } from "@/data/sheets-repository";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json(getAdminSafeConfigView());
}

export async function PUT(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as AdminConfigUpdateInput;
    const saved = saveAdminConfig(body);
    invalidateGatewayCache();
    return NextResponse.json(saved);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "ไม่สามารถบันทึกการตั้งค่าได้";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
