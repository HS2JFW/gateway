import { NextRequest, NextResponse } from "next/server";
import {
  canUserViewApplication,
  getStationApplicationByRef,
  verifyApplicationDownloadToken,
} from "@/data/applications-repo";
import { getCurrentSessionUser } from "@/data/session";
import { generateAr01Pdf } from "@/domain/ar01-pdf";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ ref: string }> },
) {
  const { ref } = await context.params;
  const found = getStationApplicationByRef(decodeURIComponent(ref));
  if (!found) {
    return NextResponse.json({ error: "ไม่พบคำขอที่ระบุ" }, { status: 404 });
  }

  const token = request.nextUrl.searchParams.get("token");
  const sessionUser = await getCurrentSessionUser();
  const hasRoleAccess = sessionUser
    ? canUserViewApplication(sessionUser, found.record)
    : false;
  const hasValidToken = verifyApplicationDownloadToken(found.tokenHash, token);

  if (!hasRoleAccess && !hasValidToken) {
    return NextResponse.json(
      { error: "ไม่มีสิทธิ์ดาวน์โหลดเอกสารนี้" },
      { status: 401 },
    );
  }

  try {
    const pdfBytes = await generateAr01Pdf(found.record);
    const safeFilename = `AR-01-${found.record.payload.applicantCallsign || found.record.referenceCode}.pdf`.replace(
      /[^A-Za-z0-9_.-]/g,
      "_",
    );

    return new NextResponse(Buffer.from(pdfBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[GET /api/applications/[ref]/pdf] Error:", error);
    return NextResponse.json(
      { error: "ไม่สามารถสร้างไฟล์ PDF ได้ในขณะนี้" },
      { status: 500 },
    );
  }
}
