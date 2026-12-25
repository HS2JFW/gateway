import {
  evaluateLicenseExpiry,
  type LicenseReminderTier,
} from "@/domain/license-expiry";
import { formatThaiBuddhistDate } from "@/domain/ar01-types";
import {
  listStationApplications,
  recordApplicationEvent,
} from "./applications-repo";
import { getAppDb } from "./db";
import { notifyLicenseExpiring } from "./mailer";
import {
  notifyAdmins,
  notifyApplicantInApp,
  notifyControlAssociationsForProvince,
} from "./notifications-repo";

const TIER_LABELS: Record<LicenseReminderTier, string> = {
  "90d": "แจ้งเตือนล่วงหน้า 90 วัน",
  "30d": "แจ้งเตือนเร่งด่วน 30 วัน",
  "7d": "แจ้งเตือนครั้งสุดท้าย 7 วัน",
  expired: "ใบอนุญาตหมดอายุแล้ว",
};

function hasReminderBeenSent(
  referenceCode: string,
  tier: LicenseReminderTier,
): boolean {
  const db = getAppDb();
  const row = db
    .prepare(
      "SELECT 1 as ok FROM license_expiry_reminders WHERE reference_code = ? AND tier = ?",
    )
    .get(referenceCode, tier) as { ok?: number } | undefined;
  return Boolean(row?.ok);
}

function recordReminderSent(
  referenceCode: string,
  tier: LicenseReminderTier,
): void {
  const db = getAppDb();
  db.prepare(`
    INSERT OR IGNORE INTO license_expiry_reminders (reference_code, tier, sent_at)
    VALUES (?, ?, ?)
  `).run(referenceCode, tier, new Date().toISOString());
}

export interface LicenseExpiryCheckResult {
  checked: number;
  triggered: number;
  sent: {
    referenceCode: string;
    callsign: string;
    tier: LicenseReminderTier;
    daysRemaining: number;
    emailSent: boolean;
  }[];
}

/**
 * Checks all issued AR-01 licenses against 90d / 30d / 7d / expired thresholds.
 * Idempotent: each (referenceCode, tier) reminder is sent at most once.
 */
export async function runLicenseExpiryCheck(
  nowMs: number = Date.now(),
): Promise<LicenseExpiryCheckResult> {
  const apps = listStationApplications().filter(
    (a) => a.status === "license_issued" && a.license?.licenseExpireDate,
  );

  const sent: LicenseExpiryCheckResult["sent"] = [];

  for (const app of apps) {
    const evalRes = evaluateLicenseExpiry(app.license?.licenseExpireDate, nowMs);
    if (!evalRes.reminderTier || evalRes.daysRemaining === null) continue;

    if (hasReminderBeenSent(app.referenceCode, evalRes.reminderTier)) {
      continue;
    }

    const callsign =
      app.license?.stationCallsign || app.payload.applicantCallsign;
    const expireThai =
      formatThaiBuddhistDate(app.license?.licenseExpireDate) || "-";
    const tierLabel = TIER_LABELS[evalRes.reminderTier];
    const renewLink = `/apply?renew=${encodeURIComponent(app.referenceCode)}`;
    const title =
      evalRes.daysRemaining < 0
        ? `ใบอนุญาต ${callsign} หมดอายุแล้ว`
        : `ใบอนุญาต ${callsign} ใกล้หมดอายุ (เหลือ ${evalRes.daysRemaining} วัน)`;
    const body = `หมดอายุ ${expireThai} · เลขที่ใบอนุญาต ${app.license?.licenseNumber || "-"}`;

    // Record first so concurrent runs never double-send
    recordReminderSent(app.referenceCode, evalRes.reminderTier);

    // 1. In-app notifications to Applicant, Provincial Control Association, and Admin
    notifyApplicantInApp(app, title, `${body} — กดเพื่อยื่นต่ออายุ AR-01`, renewLink, "license");
    notifyControlAssociationsForProvince(
      app.payload.stationProvince,
      title,
      `จ.${app.payload.stationProvince} · ${body}`,
      "/admin",
      "license",
    );
    notifyAdmins(
      title,
      `จ.${app.payload.stationProvince} · ${body}`,
      "/admin",
      "license",
    );

    // 2. Email reminder (best-effort)
    const mail = await notifyLicenseExpiring(
      app,
      evalRes.daysRemaining,
      tierLabel,
    ).catch(() => ({ sent: false, recipients: [] as string[] }));

    recordApplicationEvent(
      app.referenceCode,
      "System Scheduler",
      "system",
      `license_expiry_reminder_${evalRes.reminderTier}`,
      `${tierLabel} (${evalRes.label})${mail.sent ? ` · ส่งอีเมลแล้ว` : ""}`,
    );

    sent.push({
      referenceCode: app.referenceCode,
      callsign,
      tier: evalRes.reminderTier,
      daysRemaining: evalRes.daysRemaining,
      emailSent: mail.sent,
    });
  }

  return {
    checked: apps.length,
    triggered: sent.length,
    sent,
  };
}

let lastDailyCheckAt = 0;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Lightweight in-process daily guard so reminders run automatically once per day
 * even if no external Cron job is configured.
 */
export function maybeTriggerDailyLicenseExpiryCheck(): void {
  const now = Date.now();
  if (now - lastDailyCheckAt < ONE_DAY_MS) return;
  lastDailyCheckAt = now;
  runLicenseExpiryCheck(now).catch((err) => {
    console.error("[LicenseExpiryCheck] Daily check error:", err);
  });
}
