import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/data/admin-auth";
import {
  deleteUploadedCoverage,
  importRadioMobileZipBuffer,
  listCoverageOverlays,
} from "@/data/coverage-loader";
import { invalidateGatewayCache } from "@/data/sheets-repository";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ items: listCoverageOverlays() });
}

export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const files = formData.getAll("files");
    const singleFile = formData.get("file");
    const overrideCallsign = formData.get("callsign")?.toString();

    const fileList: File[] = [];
    for (const f of [...files, ...(singleFile ? [singleFile] : [])]) {
      if (f instanceof File && f.size > 0) {
        fileList.push(f);
      }
    }

    if (fileList.length === 0) {
      return NextResponse.json(
        { error: "กรุณาเลือกไฟล์ .zip จาก Radio Mobile อย่างน้อย 1 ไฟล์" },
        { status: 400 },
      );
    }

    const imported = [];
    const errors: { filename: string; error: string }[] = [];

    for (const file of fileList) {
      try {
        const buffer = Buffer.from(await file.arrayBuffer());
        const item = importRadioMobileZipBuffer(
          buffer,
          file.name,
          fileList.length === 1 ? overrideCallsign : undefined,
        );
        imported.push(item);
      } catch (err) {
        errors.push({
          filename: file.name,
          error: err instanceof Error ? err.message : "นำเข้าไฟล์ไม่สำเร็จ",
        });
      }
    }

    if (imported.length > 0) {
      invalidateGatewayCache();
    }

    return NextResponse.json({
      imported,
      errors,
      items: listCoverageOverlays(),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "อัปโหลดไฟล์ไม่สำเร็จ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const callsign = request.nextUrl.searchParams.get("callsign")?.trim();
  if (!callsign) {
    return NextResponse.json({ error: "Missing callsign" }, { status: 400 });
  }

  const deleted = deleteUploadedCoverage(callsign);
  if (!deleted) {
    return NextResponse.json(
      { error: "ไม่พบไฟล์ที่อัปโหลดสำหรับ Callsign นี้ (หรือเป็นไฟล์ตัวอย่างในระบบ)" },
      { status: 404 },
    );
  }

  invalidateGatewayCache();
  return NextResponse.json({ deleted: true, items: listCoverageOverlays() });
}
