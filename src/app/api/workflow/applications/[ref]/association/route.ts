import { NextRequest, NextResponse } from "next/server";
import {
  getStationApplicationByRef,
  recordApplicationEvent,
  updateStationApplicationReview,
} from "@/data/applications-repo";
import {
  notifyApplicationRejected,
  notifyNbtcAssociationApproved,
} from "@/data/mailer";
import {
  notifyApplicantInApp,
  notifyNbtcOfficers,
} from "@/data/notifications-repo";
import { getCurrentSessionUser } from "@/data/session";
import {
  isAssociationSectionLocked,
  type Ar01AssociationSection,
} from "@/domain/ar01-types";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ ref: string }> },
) {
  const user = await getCurrentSessionUser();
  if (!user || !["admin", "control_association"].includes(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { ref } = await context.params;
  const found = getStationApplicationByRef(decodeURIComponent(ref));
  if (!found) {
    return NextResponse.json({ error: "ไม่พบคำขอ" }, { status: 404 });
  }

  if (
    user.role === "control_association" &&
    !user.assignedProvinces.includes(found.record.payload.stationProvince)
  ) {
    return NextResponse.json(
      { error: "คุณไม่มีสิทธิ์พิจารณาคำขอของจังหวัดนี้" },
      { status: 403 },
    );
  }

  if (isAssociationSectionLocked(found.record.status)) {
    return NextResponse.json(
      {
        error:
          "คำขอนี้ถูกส่งต่อให้ กสทช. หรือดำเนินการเสร็จสิ้นแล้ว ไม่สามารถแก้ไขข้อมูลส่วนของสมาคมฯ ได้ (ดูข้อมูลได้อย่างเดียว)",
      },
      { status: 409 },
    );
  }

  const body = (await request.json()) as {
    action?: "approve" | "reject" | "save_draft";
    association?: Partial<Ar01AssociationSection>;
    reason?: string;
    adminNote?: string;
  };

  const action = body.action ?? "save_draft";
  const assocPatch: Partial<Ar01AssociationSection> = {
    ...(body.association ?? {}),
    ...(user.associationName && !body.association?.associationName
      ? { associationName: user.associationName }
      : {}),
  };

  if (action === "save_draft") {
    const updated = updateStationApplicationReview(found.record.referenceCode, {
      association: assocPatch,
      ...(user.role === "admin" && body.adminNote !== undefined
        ? { adminNote: body.adminNote }
        : {}),
    });
    return NextResponse.json({ ok: true, record: updated });
  }

  if (action === "approve") {
    const updated = updateStationApplicationReview(found.record.referenceCode, {
      status: "association_approved",
      association: assocPatch,
    })!;

    recordApplicationEvent(
      updated.referenceCode,
      user.name,
      user.role,
      "association_approved",
      `สมาคมฯ อนุมัติคำขอ (${updated.association.associationName || user.associationName || "สมาคมฯ"})`,
    );

    notifyNbtcOfficers(
      `สมาคมฯ อนุมัติคำขอ AR-01 (${updated.payload.applicantCallsign})`,
      `จ.${updated.payload.stationProvince} · ${updated.referenceCode} รอ กสทช. พิจารณาออกใบอนุญาต`,
      "/admin",
      "application",
    );
    notifyApplicantInApp(
      updated,
      `สมาคมฯ อนุมัติคำขอ AR-01 แล้ว`,
      `${updated.referenceCode} ถูกส่งต่อให้เจ้าหน้าที่ กสทช. พิจารณาแล้ว`,
      "/my-applications",
      "application",
    );

    const mailResult = await notifyNbtcAssociationApproved(updated);
    recordApplicationEvent(
      updated.referenceCode,
      "System Mailer",
      "system",
      mailResult.sent ? "email_nbtc_sent" : "email_nbtc_failed",
      mailResult.sent
        ? `ส่งอีเมลแจ้ง กสทช. พร้อม PDF AR-01 แล้ว: ${mailResult.recipients.join(", ")}`
        : mailResult.error ?? "ส่งอีเมลแจ้ง กสทช. ไม่สำเร็จ",
    );

    return NextResponse.json({
      ok: true,
      record: updated,
      email: mailResult,
    });
  }

  if (action === "reject") {
    const reason = body.reason?.trim() || body.association?.opinion?.trim() || "";
    const updated = updateStationApplicationReview(found.record.referenceCode, {
      status: "association_rejected",
      association: assocPatch,
    })!;

    recordApplicationEvent(
      updated.referenceCode,
      user.name,
      user.role,
      "association_rejected",
      reason || "สมาคมฯ ไม่อนุมัติ",
    );

    notifyApplicantInApp(
      updated,
      `สมาคมฯ ไม่อนุมัติคำขอ AR-01`,
      `${updated.referenceCode}: ${reason || "กรุณาตรวจสอบรายละเอียด"}`,
      "/my-applications",
      "revision",
    );

    const mailResult = await notifyApplicationRejected(
      updated,
      "association",
      reason,
    );
    recordApplicationEvent(
      updated.referenceCode,
      "System Mailer",
      "system",
      mailResult.sent ? "email_reject_sent" : "email_reject_failed",
      mailResult.sent
        ? `แจ้งผลการพิจารณาให้ผู้ขอแล้ว: ${mailResult.recipients.join(", ")}`
        : mailResult.error ?? "ส่งอีเมลไม่สำเร็จ",
    );

    return NextResponse.json({
      ok: true,
      record: updated,
      email: mailResult,
    });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
