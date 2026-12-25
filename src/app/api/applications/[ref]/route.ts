import { NextRequest, NextResponse } from "next/server";
import {
  getStationApplicationByRef,
  isApplicationOwnedByUser,
  recordApplicationEvent,
  reviseStationApplicationByApplicant,
} from "@/data/applications-repo";
import { notifyNbtcApplicantRevised } from "@/data/mailer";
import { notifyAdmins, notifyNbtcOfficers } from "@/data/notifications-repo";
import { getCurrentSessionUser } from "@/data/session";
import {
  canApplicantEditApplication,
  validateAr01Payload,
} from "@/domain/ar01-types";

export const dynamic = "force-dynamic";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ ref: string }> },
) {
  const user = await getCurrentSessionUser();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบก่อนดำเนินการ" }, { status: 401 });
  }

  const { ref } = await context.params;
  const found = getStationApplicationByRef(decodeURIComponent(ref));
  if (!found) {
    return NextResponse.json({ error: "ไม่พบคำขอ AR-01" }, { status: 404 });
  }

  if (!isApplicationOwnedByUser(user, found.record)) {
    return NextResponse.json(
      { error: "คุณไม่มีสิทธิ์แก้ไขคำขอ AR-01 รายการนี้" },
      { status: 403 },
    );
  }

  if (!canApplicantEditApplication(found.record.status)) {
    return NextResponse.json(
      {
        error:
          "แบบคำขอนี้ถูกล็อกเป็นดูข้อมูลเท่านั้น จะสามารถแก้ไขได้เฉพาะเมื่อ กสทช. ส่งกลับให้แก้ไข",
      },
      { status: 409 },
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

  // Enforce stationProvince locked to the already-approved province
  const validated = validateAr01Payload({
    ...body,
    stationProvince: found.record.payload.stationProvince,
  });
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const updated = reviseStationApplicationByApplicant(
    found.record.referenceCode,
    validated.data,
  );
  if (!updated) {
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกการแก้ไขคำขอได้ในขณะนี้" },
      { status: 409 },
    );
  }

  recordApplicationEvent(
    updated.referenceCode,
    `${user.name} (${updated.payload.applicantCallsign})`,
    user.role,
    "applicant_revised_for_nbtc",
    "ผู้ขอแก้ไขข้อมูลตามคำแนะนำของ กสทช. และส่งตรงกลับไปยัง กสทช. (ไม่ต้องให้สมาคมฯ อนุมัติซ้ำ)",
  );

  notifyNbtcOfficers(
    `ผู้ขอส่ง AR-01 ฉบับแก้ไขแล้ว (${updated.payload.applicantCallsign})`,
    `จ.${updated.payload.stationProvince} · ${updated.referenceCode} ส่งตรงกลับ กสทช. แล้ว`,
    "/admin",
    "revision",
  );
  notifyAdmins(
    `ผู้ขอส่ง AR-01 ฉบับแก้ไขแล้ว (${updated.payload.applicantCallsign})`,
    `จ.${updated.payload.stationProvince} · ${updated.referenceCode}`,
    "/admin",
    "revision",
  );

  const mailResult = await notifyNbtcApplicantRevised(updated);
  recordApplicationEvent(
    updated.referenceCode,
    "System Mailer",
    "system",
    mailResult.sent ? "email_nbtc_revised_sent" : "email_nbtc_revised_failed",
    mailResult.sent
      ? `ส่งอีเมลแจ้ง กสทช. (ฉบับแก้ไข) แล้ว: ${mailResult.recipients.join(", ")}`
      : mailResult.error ?? "ส่งอีเมลแจ้ง กสทช. ไม่สำเร็จ",
  );

  return NextResponse.json({
    ok: true,
    referenceCode: updated.referenceCode,
    pdfUrl: `/api/applications/${encodeURIComponent(updated.referenceCode)}/pdf`,
    createdAt: updated.updatedAt,
    email: mailResult,
  });
}
