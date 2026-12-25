import fs from "fs";
import path from "path";
import nodemailer, { type SendMailOptions } from "nodemailer";
import { generateAr01Pdf } from "@/domain/ar01-pdf";
import {
  APPLICATION_REASON_LABELS,
  STATION_TYPE_LABELS,
  formatThaiBuddhistDate,
  type StationApplicationRecord,
} from "@/domain/ar01-types";
import {
  FEEDBACK_CATEGORY_LABELS,
  type FeedbackRecord,
} from "@/domain/feedback-types";
import { getDecryptedOAuthConfig, getDecryptedSmtpConfig } from "./config-store";
import { getLicensesDataDir } from "./data-dir";
import {
  findActiveNbtcOfficers,
  findAssociationsForProvince,
} from "./users-repo";

export interface MailResult {
  sent: boolean;
  recipients: string[];
  error?: string;
}

function createTransporter() {
  const smtp = getDecryptedSmtpConfig();
  if (!smtp.host || !smtp.fromEmail) {
    return null;
  }
  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port || 587,
    secure: smtp.secure,
    ...(smtp.user
      ? {
          auth: {
            user: smtp.user,
            pass: smtp.pass,
          },
        }
      : {}),
  });
  return { transporter, smtp };
}

function uniqueEmails(list: (string | undefined | null)[]): string[] {
  const set = new Set<string>();
  for (const item of list) {
    if (!item) continue;
    for (const part of item.split(/[,;]/)) {
      const clean = part.trim().toLowerCase();
      if (clean && clean.includes("@")) set.add(clean);
    }
  }
  return Array.from(set);
}

export async function sendTestEmail(to: string): Promise<MailResult> {
  const setup = createTransporter();
  if (!setup) {
    return {
      sent: false,
      recipients: [],
      error: "ยังไม่ได้ตั้งค่า SMTP Host หรือ From Email ในหน้า Admin",
    };
  }
  const recipients = uniqueEmails([to]);
  if (recipients.length === 0) {
    return { sent: false, recipients: [], error: "กรุณาระบุอีเมลปลายทาง" };
  }
  try {
    await setup.transporter.sendMail({
      from: `"${setup.smtp.fromName}" <${setup.smtp.fromEmail}>`,
      to: recipients.join(", "),
      subject: "[GatewayMap] ทดสอบการส่งอีเมล SMTP สำเร็จ",
      text: "ระบบ GatewayMap สามารถเชื่อมต่อและส่งอีเมลผ่าน SMTP ได้เรียบร้อยแล้ว",
    });
    return { sent: true, recipients };
  } catch (err) {
    return {
      sent: false,
      recipients,
      error: err instanceof Error ? err.message : "ส่งอีเมลทดสอบไม่สำเร็จ",
    };
  }
}

/**
 * Step 1 -> 2: Notify Provincial Control Association(s) when a new AR-01 is submitted.
 */
export async function notifyAssociationNewApplication(
  record: StationApplicationRecord,
): Promise<MailResult> {
  const setup = createTransporter();
  if (!setup) {
    return { sent: false, recipients: [], error: "SMTP ยังไม่ได้ตั้งค่า" };
  }

  const associations = findAssociationsForProvince(
    record.payload.stationProvince,
  );
  const recipients = uniqueEmails([
    ...associations.map((a) => a.associationEmail || a.email),
    ...(associations.length === 0 ? [setup.smtp.adminNotifyEmail] : []),
  ]);

  if (recipients.length === 0) {
    return {
      sent: false,
      recipients: [],
      error: `ไม่พบอีเมลสมาคมฯ ประจำจังหวัด${record.payload.stationProvince}`,
    };
  }

  const baseUrl = getDecryptedOAuthConfig().publicBaseUrl;
  try {
    await setup.transporter.sendMail({
      from: `"${setup.smtp.fromName}" <${setup.smtp.fromEmail}>`,
      to: recipients.join(", "),
      subject: `[AR-01] คำขอใหม่ ${record.payload.applicantCallsign} (${record.payload.stationProvince}) — ${record.referenceCode}`,
      text: [
        `มีคำขออนุญาตตั้งสถานีเชื่อมโยงโครงข่ายอื่น (แบบ AR-01) เข้ามาใหม่`,
        ``,
        `เลขที่คำขอ: ${record.referenceCode}`,
        `ผู้ขอรับอนุญาต: ${record.payload.applicantName} (${record.payload.applicantCallsign})`,
        `จังหวัดที่ตั้งสถานี: ${record.payload.stationProvince}`,
        `ประเภทสถานี: ${STATION_TYPE_LABELS[record.payload.stationType]}`,
        `เหตุผล: ${APPLICATION_REASON_LABELS[record.payload.reason]}`,
        `ความถี่ที่ขอ: ${record.payload.expectedFrequency1 || "-"}`,
        ``,
        `กรุณาเข้าสู่ระบบเพื่อตรวจสอบและกรอกส่วนที่ 9–10 ที่: ${baseUrl}/admin`,
      ].join("\n"),
    });
    return { sent: true, recipients };
  } catch (err) {
    return {
      sent: false,
      recipients,
      error: err instanceof Error ? err.message : "ส่งอีเมลแจ้งสมาคมฯ ไม่สำเร็จ",
    };
  }
}

/**
 * Step 2 -> 3: Notify NBTC Officers when a Provincial Control Association approves an AR-01.
 * Attaches the completed 6-page AR-01 PDF (including Sections 9–10).
 */
export async function notifyNbtcAssociationApproved(
  record: StationApplicationRecord,
): Promise<MailResult> {
  const setup = createTransporter();
  if (!setup) {
    return { sent: false, recipients: [], error: "SMTP ยังไม่ได้ตั้งค่า" };
  }

  const officers = findActiveNbtcOfficers();
  const recipients = uniqueEmails([
    ...officers.map((o) => o.email),
    setup.smtp.nbtcNotifyEmail,
  ]);

  if (recipients.length === 0) {
    return {
      sent: false,
      recipients: [],
      error: "ไม่พบอีเมลเจ้าหน้าที่ กสทช. (NBTC Officer หรือ NBTC Notify Email)",
    };
  }

  const baseUrl = getDecryptedOAuthConfig().publicBaseUrl;
  try {
    const pdfBytes = await generateAr01Pdf(record);
    await setup.transporter.sendMail({
      from: `"${setup.smtp.fromName}" <${setup.smtp.fromEmail}>`,
      to: recipients.join(", "),
      subject: `[กสทช. / AR-01 อนุมัติโดยสมาคมฯ] ${record.payload.applicantCallsign} (${record.payload.stationProvince}) — ${record.referenceCode}`,
      text: [
        `สมาคมวิทยุสมัครเล่นควบคุมข่ายได้ตรวจสอบและอนุมัติแบบ AR-01 เรียบร้อยแล้ว`,
        ``,
        `เลขที่คำขอ: ${record.referenceCode}`,
        `ผู้ขอรับอนุญาต: ${record.payload.applicantName} (${record.payload.applicantCallsign})`,
        `จังหวัดที่ตั้งสถานี: ${record.payload.stationProvince}`,
        `ประเภทสถานี: ${STATION_TYPE_LABELS[record.payload.stationType]}`,
        `สมาคมฯ ที่รับรอง: ${record.association.associationName || "-"}`,
        `ความเห็นสมาคมฯ: ${record.association.opinion || "-"}`,
        ``,
        `ไฟล์แบบฟอร์ม AR-01 (ครบ 6 หน้า รวมส่วนที่ 9–10) แนบมาพร้อมอีเมลนี้แล้ว`,
        `เข้าสู่ระบบเพื่อดำเนินการออกใบอนุญาต: ${baseUrl}/admin`,
      ].join("\n"),
      attachments: [
        {
          filename: `AR-01-${record.payload.applicantCallsign}-${record.referenceCode}.pdf`,
          content: Buffer.from(pdfBytes),
          contentType: "application/pdf",
        },
      ],
    });
    return { sent: true, recipients };
  } catch (err) {
    return {
      sent: false,
      recipients,
      error: err instanceof Error ? err.message : "ส่งอีเมลแจ้ง กสทช. ไม่สำเร็จ",
    };
  }
}

/**
 * Step 4 -> 5: Send copy of the issued Station License to BOTH the Applicant
 * and the Provincial Control Association(s).
 */
export async function notifyLicenseIssued(
  record: StationApplicationRecord,
): Promise<MailResult> {
  const setup = createTransporter();
  if (!setup) {
    return { sent: false, recipients: [], error: "SMTP ยังไม่ได้ตั้งค่า" };
  }

  const associations = findAssociationsForProvince(
    record.payload.stationProvince,
  );
  const recipients = uniqueEmails([
    record.payload.email,
    ...associations.map((a) => a.associationEmail || a.email),
  ]);

  if (recipients.length === 0) {
    return {
      sent: false,
      recipients: [],
      error: "ไม่พบอีเมลผู้ขอรับอนุญาตหรือสมาคมฯ",
    };
  }

  const lic = record.license;
  const attachments: SendMailOptions["attachments"] = [];
  if (lic?.fileName) {
    const filePath = path.join(getLicensesDataDir(), path.basename(lic.fileName));
    if (fs.existsSync(filePath)) {
      attachments.push({
        filename: lic.originalFileName || lic.fileName,
        content: fs.readFileSync(filePath),
        contentType: lic.mimeType || "application/pdf",
      });
    }
  }

  try {
    await setup.transporter.sendMail({
      from: `"${setup.smtp.fromName}" <${setup.smtp.fromEmail}>`,
      to: recipients.join(", "),
      subject: `[ออกใบอนุญาตแล้ว] สถานีเชื่อมโยง ${lic?.stationCallsign || record.payload.applicantCallsign} — ${record.referenceCode}`,
      text: [
        `สำนักงาน กสทช. ได้ออกใบอนุญาตตั้งสถานีวิทยุสมัครเล่นที่เชื่อมโยงผ่านโครงข่ายอื่นเรียบร้อยแล้ว`,
        ``,
        `เลขที่คำขอ: ${record.referenceCode}`,
        `เลขที่ใบอนุญาต: ${lic?.licenseNumber || "-"}`,
        `สัญญาณเรียกขานสถานี: ${lic?.stationCallsign || record.payload.applicantCallsign}`,
        `ความถี่/ช่องสัญญาณที่ได้รับอนุญาต: ${lic?.assignedFrequency || record.payload.expectedFrequency1 || "-"}`,
        `CTCSS Tone: ${lic?.ctcssTone || "-"}`,
        `วันที่ออกใบอนุญาต: ${formatThaiBuddhistDate(lic?.licensedDate) || "-"}`,
        `วันหมดอายุใบอนุญาต: ${formatThaiBuddhistDate(lic?.licenseExpireDate) || "-"}`,
        `จังหวัดที่ตั้งสถานี: ${record.payload.stationProvince}`,
        ``,
        `สำเนาใบอนุญาตได้แนบมาพร้อมอีเมลฉบับนี้เรียบร้อยแล้ว`,
      ].join("\n"),
      attachments,
    });
    return { sent: true, recipients };
  } catch (err) {
    return {
      sent: false,
      recipients,
      error: err instanceof Error ? err.message : "ส่งสำเนาใบอนุญาตไม่สำเร็จ",
    };
  }
}

export async function notifyApplicantRevisionRequested(
  record: StationApplicationRecord,
  reason: string,
): Promise<MailResult> {
  const setup = createTransporter();
  if (!setup) {
    return { sent: false, recipients: [], error: "SMTP ยังไม่ได้ตั้งค่า" };
  }

  const recipients = uniqueEmails([record.payload.email]);
  if (recipients.length === 0) {
    return { sent: false, recipients: [], error: "ไม่พบอีเมลผู้ขอรับอนุญาต" };
  }

  const baseUrl = getDecryptedOAuthConfig().publicBaseUrl;
  const editUrl = `${baseUrl}/apply?edit=${encodeURIComponent(record.referenceCode)}`;
  try {
    await setup.transporter.sendMail({
      from: `"${setup.smtp.fromName}" <${setup.smtp.fromEmail}>`,
      to: recipients.join(", "),
      subject: `[กสทช. ส่งกลับให้แก้ไข AR-01] ${record.payload.applicantCallsign} — ${record.referenceCode}`,
      text: [
        `เจ้าหน้าที่ กสทช. ได้ตรวจสอบแบบคำขอ AR-01 และส่งกลับให้ท่านแก้ไขข้อมูลเพิ่มเติม`,
        ``,
        `เลขที่คำขอ: ${record.referenceCode}`,
        `ผู้ขอรับอนุญาต: ${record.payload.applicantName} (${record.payload.applicantCallsign})`,
        `จังหวัดที่ตั้งสถานี: ${record.payload.stationProvince}`,
        `รายละเอียดที่ต้องแก้ไข: ${reason || "-"}`,
        ``,
        `กรุณาเข้าสู่ระบบเพื่อแก้ไขและส่งกลับ กสทช. โดยตรง (ไม่ต้องให้สมาคมฯ อนุมัติซ้ำ):`,
        editUrl,
      ].join("\n"),
    });
    return { sent: true, recipients };
  } catch (err) {
    return {
      sent: false,
      recipients,
      error: err instanceof Error ? err.message : "ส่งอีเมลแจ้งแก้ไขไม่สำเร็จ",
    };
  }
}

export async function notifyNbtcApplicantRevised(
  record: StationApplicationRecord,
): Promise<MailResult> {
  const setup = createTransporter();
  if (!setup) {
    return { sent: false, recipients: [], error: "SMTP ยังไม่ได้ตั้งค่า" };
  }

  const officers = findActiveNbtcOfficers();
  const recipients = uniqueEmails([
    ...officers.map((o) => o.email),
    setup.smtp.nbtcNotifyEmail,
  ]);

  if (recipients.length === 0) {
    return {
      sent: false,
      recipients: [],
      error: "ไม่พบอีเมลเจ้าหน้าที่ กสทช. (NBTC Officer หรือ NBTC Notify Email)",
    };
  }

  const baseUrl = getDecryptedOAuthConfig().publicBaseUrl;
  try {
    const pdfBytes = await generateAr01Pdf(record);
    await setup.transporter.sendMail({
      from: `"${setup.smtp.fromName}" <${setup.smtp.fromEmail}>`,
      to: recipients.join(", "),
      subject: `[กสทช. / ผู้ขอส่งแบบ AR-01 ฉบับแก้ไขแล้ว] ${record.payload.applicantCallsign} (${record.payload.stationProvince}) — ${record.referenceCode}`,
      text: [
        `ผู้ขอรับอนุญาตได้แก้ไขข้อมูลในแบบ AR-01 ตามที่ กสทช. แจ้ง และส่งกลับมายัง กสทช. โดยตรงเรียบร้อยแล้ว (คงการรับรองจากสมาคมฯ เดิมไว้)`,
        ``,
        `เลขที่คำขอ: ${record.referenceCode}`,
        `ผู้ขอรับอนุญาต: ${record.payload.applicantName} (${record.payload.applicantCallsign})`,
        `จังหวัดที่ตั้งสถานี: ${record.payload.stationProvince}`,
        `ความถี่ที่ขอ: ${record.payload.expectedFrequency1 || "-"}`,
        ``,
        `ไฟล์แบบฟอร์ม AR-01 ฉบับอัปเดตแนบมาพร้อมอีเมลนี้แล้ว`,
        `เข้าสู่ระบบเพื่อตรวจสอบและออกใบอนุญาต: ${baseUrl}/admin`,
      ].join("\n"),
      attachments: [
        {
          filename: `AR-01-${record.payload.applicantCallsign}-${record.referenceCode}-revised.pdf`,
          content: Buffer.from(pdfBytes),
          contentType: "application/pdf",
        },
      ],
    });
    return { sent: true, recipients };
  } catch (err) {
    return {
      sent: false,
      recipients,
      error: err instanceof Error ? err.message : "ส่งอีเมลแจ้ง กสทช. ไม่สำเร็จ",
    };
  }
}

export async function notifyLicenseExpiring(
  record: StationApplicationRecord,
  daysRemaining: number,
  tierLabel: string,
): Promise<MailResult> {
  const setup = createTransporter();
  if (!setup) {
    return { sent: false, recipients: [], error: "SMTP ยังไม่ได้ตั้งค่า" };
  }

  const associations = findAssociationsForProvince(
    record.payload.stationProvince,
  );
  const recipients = uniqueEmails([
    record.payload.email,
    ...associations.map((a) => a.associationEmail || a.email),
    setup.smtp.adminNotifyEmail,
  ]);

  if (recipients.length === 0) {
    return { sent: false, recipients: [], error: "ไม่พบอีเมลผู้รับแจ้งเตือน" };
  }

  const baseUrl = getDecryptedOAuthConfig().publicBaseUrl;
  const renewUrl = `${baseUrl}/apply?renew=${encodeURIComponent(record.referenceCode)}`;
  const callsign =
    record.license?.stationCallsign || record.payload.applicantCallsign;
  const expireThai =
    formatThaiBuddhistDate(record.license?.licenseExpireDate) || "-";
  const statusText =
    daysRemaining < 0
      ? `หมดอายุแล้ว ${Math.abs(daysRemaining)} วัน`
      : daysRemaining === 0
        ? "หมดอายุวันนี้"
        : `เหลือเวลาอีก ${daysRemaining} วัน`;

  try {
    await setup.transporter.sendMail({
      from: `"${setup.smtp.fromName}" <${setup.smtp.fromEmail}>`,
      to: recipients.join(", "),
      subject: `[แจ้งเตือนใบอนุญาต${daysRemaining < 0 ? "หมดอายุแล้ว" : "ใกล้หมดอายุ"}] ${callsign} (${statusText})`,
      text: [
        `แจ้งเตือนอายุใบอนุญาตสถานีเชื่อมโยงโครงข่ายอื่น (${tierLabel})`,
        ``,
        `สัญญาณเรียกขานสถานี: ${callsign}`,
        `จังหวัด: ${record.payload.stationProvince}`,
        `เลขที่ใบอนุญาต: ${record.license?.licenseNumber || "-"}`,
        `วันหมดอายุใบอนุญาต: ${expireThai} (${statusText})`,
        `เลขที่คำขอเดิม: ${record.referenceCode}`,
        ``,
        `ท่านสามารถยื่นคำขอต่ออายุใบอนุญาต (แบบ AR-01) โดยดึงข้อมูลเดิมอัตโนมัติได้ที่:`,
        renewUrl,
      ].join("\n"),
    });
    return { sent: true, recipients };
  } catch (err) {
    return {
      sent: false,
      recipients,
      error: err instanceof Error ? err.message : "ส่งอีเมลแจ้งเตือนไม่สำเร็จ",
    };
  }
}

export async function notifyAdminNewFeedback(
  item: FeedbackRecord,
): Promise<MailResult> {
  const setup = createTransporter();
  if (!setup) {
    return { sent: false, recipients: [], error: "SMTP ยังไม่ได้ตั้งค่า" };
  }

  const recipients = uniqueEmails([setup.smtp.adminNotifyEmail]);
  if (recipients.length === 0) {
    return {
      sent: false,
      recipients: [],
      error: "ยังไม่ได้ตั้งค่า Admin Notify Email ในหน้า Admin",
    };
  }

  const baseUrl = getDecryptedOAuthConfig().publicBaseUrl;
  const catLabel = FEEDBACK_CATEGORY_LABELS[item.category] ?? item.category;
  try {
    await setup.transporter.sendMail({
      from: `"${setup.smtp.fromName}" <${setup.smtp.fromEmail}>`,
      to: recipients.join(", "),
      subject: `[GatewayMap Feedback: ${catLabel}] ${item.subject}`,
      text: [
        `มีข้อเสนอแนะ / แจ้งปัญหาใหม่จากผู้ใช้งาน GatewayMap`,
        ``,
        `ประเภท: ${catLabel}`,
        `หัวข้อ: ${item.subject}`,
        `รายละเอียด:`,
        item.message,
        ``,
        `ผู้แจ้ง: ${item.reporterName || "-"} ${item.reporterCallsign ? `(${item.reporterCallsign})` : ""}`,
        `อีเมลติดต่อกลับ: ${item.reporterEmail || "-"}`,
        `หน้าที่แจ้ง: ${item.pagePath}`,
        ``,
        `จัดการ Feedback ได้ที่: ${baseUrl}/admin`,
      ].join("\n"),
    });
    return { sent: true, recipients };
  } catch (err) {
    return {
      sent: false,
      recipients,
      error: err instanceof Error ? err.message : "ส่งอีเมลแจ้ง Feedback ไม่สำเร็จ",
    };
  }
}

export async function notifyApplicationRejected(
  record: StationApplicationRecord,
  stage: "association" | "nbtc",
  reason: string,
): Promise<MailResult> {
  const setup = createTransporter();
  if (!setup) {
    return { sent: false, recipients: [], error: "SMTP ยังไม่ได้ตั้งค่า" };
  }

  const associations =
    stage === "nbtc"
      ? findAssociationsForProvince(record.payload.stationProvince)
      : [];
  const recipients = uniqueEmails([
    record.payload.email,
    ...associations.map((a) => a.associationEmail || a.email),
  ]);

  if (recipients.length === 0) {
    return { sent: false, recipients: [], error: "ไม่พบอีเมลผู้รับแจ้ง" };
  }

  const stageLabel =
    stage === "association"
      ? "สมาคมวิทยุสมัครเล่นควบคุมข่าย"
      : "เจ้าหน้าที่ กสทช.";

  try {
    await setup.transporter.sendMail({
      from: `"${setup.smtp.fromName}" <${setup.smtp.fromEmail}>`,
      to: recipients.join(", "),
      subject: `[แจ้งผลการพิจารณา AR-01] ${record.payload.applicantCallsign} — ${record.referenceCode}`,
      text: [
        `แจ้งผลการพิจารณาคำขออนุญาตตั้งสถานีเชื่อมโยงโครงข่ายอื่น (แบบ AR-01)`,
        ``,
        `เลขที่คำขอ: ${record.referenceCode}`,
        `ผู้ขอรับอนุญาต: ${record.payload.applicantName} (${record.payload.applicantCallsign})`,
        `ผลการพิจารณาโดย${stageLabel}: ไม่อนุมัติ / ส่งกลับแก้ไข`,
        `เหตุผล/หมายเหตุ: ${reason || "-"}`,
      ].join("\n"),
    });
    return { sent: true, recipients };
  } catch (err) {
    return {
      sent: false,
      recipients,
      error: err instanceof Error ? err.message : "ส่งอีเมลแจ้งผลไม่สำเร็จ",
    };
  }
}
