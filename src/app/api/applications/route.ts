import { NextRequest, NextResponse } from "next/server";
import {
  checkApplyRateLimit,
  createStationApplication,
  recordApplicationEvent,
  recordApplySubmission,
} from "@/data/applications-repo";
import { notifyAssociationNewApplication } from "@/data/mailer";
import {
  notifyAdmins,
  notifyControlAssociationsForProvince,
} from "@/data/notifications-repo";
import { getCurrentSessionUser } from "@/data/session";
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
    const sessionUser = await getCurrentSessionUser();
    const applicantUserId =
      sessionUser && typeof sessionUser.id === "number" ? sessionUser.id : null;

    const { record, downloadToken } = createStationApplication(
      validated.data,
      applicantUserId,
    );
    recordApplySubmission(ip);

    // In-app notifications for Admins and Provincial Control Associations
    notifyAdmins(
      `คำขอ AR-01 ใหม่ (${record.payload.applicantCallsign})`,
      `จ.${record.payload.stationProvince} · ${record.referenceCode}`,
      "/admin",
      "application",
    );
    notifyControlAssociationsForProvince(
      record.payload.stationProvince,
      `คำขอ AR-01 ใหม่ จ.${record.payload.stationProvince}`,
      `ผู้ขอ ${record.payload.applicantCallsign} · ${record.referenceCode} รอการตรวจสอบส่วนที่ 9–10`,
      "/admin",
      "application",
    );

    // Notify provincial Control Association via email (non-blocking error handling)
    const mailResult = await notifyAssociationNewApplication(record);
    recordApplicationEvent(
      record.referenceCode,
      "System Mailer",
      "system",
      mailResult.sent ? "email_association_sent" : "email_association_skipped",
      mailResult.sent
        ? `ส่งอีเมลแจ้งสมาคมฯ: ${mailResult.recipients.join(", ")}`
        : mailResult.error ?? "ไม่ได้ส่งอีเมล",
    );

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
