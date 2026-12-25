import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import {
  getStationApplicationByRef,
  recordApplicationEvent,
  updateStationApplicationReview,
} from "@/data/applications-repo";
import { ensureLicensesDataDir } from "@/data/data-dir";
import {
  notifyApplicantRevisionRequested,
  notifyApplicationRejected,
  notifyLicenseIssued,
} from "@/data/mailer";
import {
  notifyApplicantInApp,
  notifyControlAssociationsForProvince,
} from "@/data/notifications-repo";
import { getCurrentSessionUser } from "@/data/session";
import { isValidCtcssTone } from "@/domain/ar01-frequencies";
import {
  isNbtcSectionLocked,
  type StationLicenseInfo,
} from "@/domain/ar01-types";

export const dynamic = "force-dynamic";

const MAX_LICENSE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ ref: string }> },
) {
  const user = await getCurrentSessionUser();
  if (!user || !["admin", "nbtc_officer"].includes(user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { ref } = await context.params;
  const found = getStationApplicationByRef(decodeURIComponent(ref));
  if (!found) {
    return NextResponse.json({ error: "ไม่พบคำขอ" }, { status: 404 });
  }

  const contentType = request.headers.get("content-type") || "";

  // JSON action: reject, request_revision, or resend_email
  if (contentType.includes("application/json")) {
    const body = (await request.json()) as {
      action?: "reject" | "request_revision" | "resend_email";
      reason?: string;
    };

    if (body.action === "resend_email") {
      if (found.record.status !== "license_issued") {
        return NextResponse.json(
          { error: "สามารถส่งสำเนาใบอนุญาตซ้ำได้เฉพาะคำขอที่ออกใบอนุญาตแล้วเท่านั้น" },
          { status: 409 },
        );
      }
      const mailResult = await notifyLicenseIssued(found.record);
      if (found.record.license && mailResult.sent) {
        updateStationApplicationReview(found.record.referenceCode, {
          license: {
            ...found.record.license,
            lastEmailSentAt: new Date().toISOString(),
            lastEmailRecipients: mailResult.recipients,
          },
        });
      }
      recordApplicationEvent(
        found.record.referenceCode,
        user.name,
        user.role,
        mailResult.sent ? "email_license_resent" : "email_license_failed",
        mailResult.sent
          ? `ส่งอีเมลสำเนาใบอนุญาตซ้ำแล้ว: ${mailResult.recipients.join(", ")}`
          : mailResult.error ?? "ส่งอีเมลไม่สำเร็จ",
      );
      return NextResponse.json({ ok: mailResult.sent, email: mailResult });
    }

    if (isNbtcSectionLocked(found.record.status)) {
      return NextResponse.json(
        {
          error:
            "คำขอนี้ถูกล็อกในสถานะปัจจุบัน (ดูข้อมูลได้อย่างเดียว) ไม่สามารถดำเนินการซ้ำได้",
        },
        { status: 409 },
      );
    }

    if (body.action === "request_revision") {
      const reason = body.reason?.trim() || "";
      if (!reason) {
        return NextResponse.json(
          { error: "กรุณาระบุรายละเอียดหรือสิ่งที่ต้องให้ผู้ขอแก้ไข" },
          { status: 400 },
        );
      }
      const updated = updateStationApplicationReview(found.record.referenceCode, {
        status: "nbtc_revision_requested",
        adminNote: reason,
      })!;
      recordApplicationEvent(
        updated.referenceCode,
        user.name,
        user.role,
        "nbtc_revision_requested",
        `กสทช. ส่งกลับให้ผู้ขอแก้ไข: ${reason}`,
      );
      notifyApplicantInApp(
        updated,
        `กสทช. ส่งกลับให้แก้ไขคำขอ AR-01`,
        `${updated.referenceCode}: ${reason}`,
        `/apply?edit=${encodeURIComponent(updated.referenceCode)}`,
        "revision",
      );
      const mailResult = await notifyApplicantRevisionRequested(updated, reason);
      recordApplicationEvent(
        updated.referenceCode,
        "System Mailer",
        "system",
        mailResult.sent ? "email_revision_sent" : "email_revision_failed",
        mailResult.sent
          ? `ส่งอีเมลแจ้งผู้ขอแก้ไขแล้ว: ${mailResult.recipients.join(", ")}`
          : mailResult.error ?? "ส่งอีเมลแจ้งแก้ไขไม่สำเร็จ",
      );
      return NextResponse.json({ ok: true, record: updated, email: mailResult });
    }

    if (body.action === "reject") {
      const reason = body.reason?.trim() || "";
      const updated = updateStationApplicationReview(found.record.referenceCode, {
        status: "nbtc_rejected",
      })!;
      recordApplicationEvent(
        updated.referenceCode,
        user.name,
        user.role,
        "nbtc_rejected",
        reason || "กสทช. ไม่อนุมัติ",
      );
      notifyApplicantInApp(
        updated,
        `กสทช. ไม่อนุมัติคำขอ AR-01`,
        `${updated.referenceCode}: ${reason || "ไม่ผ่านการพิจารณาจาก กสทช."}`,
        "/my-applications",
        "revision",
      );
      const mailResult = await notifyApplicationRejected(updated, "nbtc", reason);
      return NextResponse.json({ ok: true, record: updated, email: mailResult });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  if (isNbtcSectionLocked(found.record.status)) {
    return NextResponse.json(
      {
        error:
          "คำขอนี้ถูกล็อกในสถานะปัจจุบัน (ดูข้อมูลได้อย่างเดียว) ไม่สามารถออกใบอนุญาตหรือแก้ไขข้อมูลได้",
      },
      { status: 409 },
    );
  }

  // Multipart form-data: attach license file & update license metadata -> issue license & email
  const formData = await request.formData();
  const file = formData.get("file");

  let storedFileName = found.record.license?.fileName || "";
  let originalFileName = found.record.license?.originalFileName || "";
  let mimeType = found.record.license?.mimeType || "application/pdf";

  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_LICENSE_BYTES) {
      return NextResponse.json(
        { error: "ไฟล์ใบอนุญาตต้องมีขนาดไม่เกิน 10 MB" },
        { status: 400 },
      );
    }
    const ext =
      ALLOWED_MIME[file.type] ||
      path.extname(file.name).toLowerCase() ||
      ".pdf";
    if (![".pdf", ".jpg", ".jpeg", ".png", ".webp"].includes(ext)) {
      return NextResponse.json(
        { error: "รองรับเฉพาะไฟล์ PDF, JPG, PNG หรือ WebP เท่านั้น" },
        { status: 400 },
      );
    }

    const safeRef = found.record.referenceCode.replace(/[^A-Za-z0-9_-]/g, "_");
    storedFileName = `license-${safeRef}-${Date.now()}${ext}`;
    originalFileName = file.name;
    mimeType = file.type || "application/pdf";

    const dir = ensureLicensesDataDir();
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(path.join(dir, storedFileName), buffer);
  }

  const rawCtcssTone = formData.get("ctcssTone")?.toString().trim() || "";
  if (!isValidCtcssTone(rawCtcssTone)) {
    return NextResponse.json(
      {
        error:
          "กรุณาเลือก CTCSS Tone จากค่ามาตรฐานที่กำหนดเท่านั้น (67.0, 71.9, 77.0, 82.5, 88.5, 94.8, 103.5, 110.9, 118.8 Hz)",
      },
      { status: 400 },
    );
  }

  const now = new Date().toISOString();
  const licenseInfo: StationLicenseInfo = {
    licenseNumber: formData.get("licenseNumber")?.toString().trim() || "",
    stationCallsign:
      formData.get("stationCallsign")?.toString().trim().toUpperCase() ||
      found.record.payload.applicantCallsign,
    assignedFrequency:
      formData.get("assignedFrequency")?.toString().trim() ||
      found.record.payload.expectedFrequency1,
    ctcssTone: rawCtcssTone,
    licensedDate: formData.get("licensedDate")?.toString().trim() || "",
    licenseExpireDate:
      formData.get("licenseExpireDate")?.toString().trim() || "",
    fileName: storedFileName,
    originalFileName,
    mimeType,
    issuedBy: user.name,
    issuedAt: now,
    lastEmailSentAt: found.record.license?.lastEmailSentAt || "",
    lastEmailRecipients: found.record.license?.lastEmailRecipients || [],
  };

  let updated = updateStationApplicationReview(found.record.referenceCode, {
    status: "license_issued",
    license: licenseInfo,
  })!;

  recordApplicationEvent(
    updated.referenceCode,
    user.name,
    user.role,
    "license_issued",
    `ออกใบอนุญาตเลขที่ ${licenseInfo.licenseNumber || "-"} (${licenseInfo.stationCallsign})`,
  );

  notifyApplicantInApp(
    updated,
    `กสทช. ออกใบอนุญาตแล้ว (${licenseInfo.stationCallsign})`,
    `เลขที่ใบอนุญาต ${licenseInfo.licenseNumber || "-"} · ${updated.referenceCode}`,
    "/my-applications",
    "license",
  );
  notifyControlAssociationsForProvince(
    updated.payload.stationProvince,
    `กสทช. ออกใบอนุญาตสถานี ${licenseInfo.stationCallsign}`,
    `จ.${updated.payload.stationProvince} · เลขที่ใบอนุญาต ${licenseInfo.licenseNumber || "-"}`,
    "/admin",
    "license",
  );

  // Automatically email license copy to Applicant + Provincial Control Association
  const mailResult = await notifyLicenseIssued(updated);
  if (mailResult.sent) {
    updated = updateStationApplicationReview(updated.referenceCode, {
      license: {
        ...licenseInfo,
        lastEmailSentAt: new Date().toISOString(),
        lastEmailRecipients: mailResult.recipients,
      },
    })!;
  }

  recordApplicationEvent(
    updated.referenceCode,
    "System Mailer",
    "system",
    mailResult.sent ? "email_license_sent" : "email_license_failed",
    mailResult.sent
      ? `ส่งสำเนาใบอนุญาตแล้ว: ${mailResult.recipients.join(", ")}`
      : mailResult.error ?? "ส่งอีเมลสำเนาใบอนุญาตไม่สำเร็จ",
  );

  return NextResponse.json({
    ok: true,
    record: updated,
    email: mailResult,
  });
}
