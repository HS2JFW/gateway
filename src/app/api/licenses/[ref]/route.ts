import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import {
  canUserViewApplication,
  getStationApplicationByRef,
} from "@/data/applications-repo";
import { getLicensesDataDir } from "@/data/data-dir";
import { getCurrentSessionUser } from "@/data/session";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ ref: string }> },
) {
  const user = await getCurrentSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { ref } = await context.params;
  const found = getStationApplicationByRef(decodeURIComponent(ref));
  if (!found || !canUserViewApplication(user, found.record)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const lic = found.record.license;
  if (!lic?.fileName) {
    return NextResponse.json({ error: "ยังไม่มีไฟล์ใบอนุญาต" }, { status: 404 });
  }

  const safeName = path.basename(lic.fileName);
  const fullPath = path.join(getLicensesDataDir(), safeName);
  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "ไม่พบไฟล์ใบอนุญาตบนเซิร์ฟเวอร์" }, { status: 404 });
  }

  const downloadName = (lic.originalFileName || safeName).replace(
    /[^A-Za-z0-9_.-]/g,
    "_",
  );

  return new NextResponse(fs.readFileSync(fullPath), {
    headers: {
      "Content-Type": lic.mimeType || "application/pdf",
      "Content-Disposition": `attachment; filename="${downloadName}"`,
      "Cache-Control": "no-store",
    },
  });
}
