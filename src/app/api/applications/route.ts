import { NextRequest, NextResponse } from "next/server";
import {
  checkApplyRateLimit,
  createStationApplication,
  recordApplySubmission,
} from "@/data/applications-repo";
import { validateAr01Payload } from "@/domain/ar01-types";

export const dynamic = "force-dynamic";

function getClientIp(request: NextRequest): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = checkApplyRateLimit(ip);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `คุณส่งคำขอครบโควตาชั่วคราวแล้ว กรุณาลองใหม่ในอีก ${Math.ceil(limit.retryAfterSeconds / 60)} นาที`,
      },
      { status: 429 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "รูปแบบข้อมูลคำขอไม่ถูกต้อง" },
      { status: 400 },
    );
  }

  // Honeypot anti-spam check
  if (typeof body.website === "string" && body.website.trim().length > 0) {
    return NextResponse.json({ error: "Rejected" }, { status: 400 });
  }

  const validated = validateAr01Payload(body);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const { record, downloadToken } = createStationApplication(validated.data);
    recordApplySubmission(ip);

    return NextResponse.json(
      {
        ok: true,
        referenceCode: record.referenceCode,
        downloadToken,
        pdfUrl: `/api/applications/${encodeURIComponent(record.referenceCode)}/pdf?token=${encodeURIComponent(downloadToken)}`,
        createdAt: record.createdAt,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("[POST /api/applications] Error:", error);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกคำขอ AR-01 ลงฐานข้อมูลได้ในขณะนี้" },
      { status: 500 },
    );
  }
}
