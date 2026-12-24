import crypto from "crypto";
import {
  EMPTY_ASSOCIATION_SECTION,
  type ApplicationEvent,
  type ApplicationStatus,
  type Ar01AssociationSection,
  type Ar01FormPayload,
  type StationApplicationRecord,
  type StationLicenseInfo,
} from "@/domain/ar01-types";
import { getAppDb } from "./db";
import type { SessionUser } from "./session";

const APPLY_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const APPLY_RATE_LIMIT_MAX = 5;
const applyAttempts = new Map<string, { count: number; resetAt: number }>();

export function checkApplyRateLimit(ip: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const entry = applyAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    applyAttempts.delete(ip);
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count >= APPLY_RATE_LIMIT_MAX) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((entry.resetAt - now) / 1000),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordApplySubmission(ip: string): void {
  const now = Date.now();
  const entry = applyAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    applyAttempts.set(ip, { count: 1, resetAt: now + APPLY_RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

interface DbRow {
  id: number;
  reference_code: string;
  applicant_user_id: number | null;
  download_token_hash: string;
  status: string;
  payload_json: string;
  association_json: string;
  license_json: string;
  admin_note: string;
  created_at: string;
  updated_at: string;
}

const VALID_STATUSES: ApplicationStatus[] = [
  "submitted",
  "association_approved",
  "association_rejected",
  "nbtc_revision_requested",
  "license_issued",
  "nbtc_rejected",
];

function rowToRecord(row: DbRow): StationApplicationRecord {
  const payload = JSON.parse(row.payload_json) as Ar01FormPayload;
  const association = {
    ...EMPTY_ASSOCIATION_SECTION,
    ...(JSON.parse(row.association_json) as Partial<Ar01AssociationSection>),
  };
  let license: StationLicenseInfo | null = null;
  try {
    const parsedLic = JSON.parse(row.license_json || "{}") as Partial<StationLicenseInfo>;
    if (parsedLic && (parsedLic.fileName || parsedLic.licenseNumber)) {
      license = {
        licenseNumber: parsedLic.licenseNumber ?? "",
        stationCallsign: parsedLic.stationCallsign ?? "",
        assignedFrequency: parsedLic.assignedFrequency ?? "",
        ctcssTone: parsedLic.ctcssTone ?? "",
        licensedDate: parsedLic.licensedDate ?? "",
        licenseExpireDate: parsedLic.licenseExpireDate ?? "",
        fileName: parsedLic.fileName ?? "",
        originalFileName: parsedLic.originalFileName ?? "",
        mimeType: parsedLic.mimeType ?? "",
        issuedBy: parsedLic.issuedBy ?? "",
        issuedAt: parsedLic.issuedAt ?? "",
        lastEmailSentAt: parsedLic.lastEmailSentAt ?? "",
        lastEmailRecipients: Array.isArray(parsedLic.lastEmailRecipients)
          ? parsedLic.lastEmailRecipients
          : [],
      };
    }
  } catch {
    license = null;
  }

  const status = (
    VALID_STATUSES.includes(row.status as ApplicationStatus)
      ? row.status
      : "submitted"
  ) as ApplicationStatus;

  return {
    id: row.id,
    referenceCode: row.reference_code,
    applicantUserId: row.applicant_user_id ?? null,
    status,
    payload,
    association,
    license,
    adminNote: row.admin_note ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function recordApplicationEvent(
  referenceCode: string,
  actorName: string,
  actorRole: string,
  action: string,
  detail = "",
): void {
  const db = getAppDb();
  db.prepare(`
    INSERT INTO application_events (
      reference_code, actor_name, actor_role, action, detail, created_at
    ) VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    referenceCode,
    actorName,
    actorRole,
    action,
    detail,
    new Date().toISOString(),
  );
}

export function getApplicationEvents(referenceCode: string): ApplicationEvent[] {
  const db = getAppDb();
  const rows = db
    .prepare(
      "SELECT * FROM application_events WHERE reference_code = ? ORDER BY id DESC LIMIT 50",
    )
    .all(referenceCode.trim()) as unknown as {
    id: number;
    reference_code: string;
    actor_name: string;
    actor_role: string;
    action: string;
    detail: string;
    created_at: string;
  }[];

  return rows.map((r) => ({
    id: r.id,
    referenceCode: r.reference_code,
    actorName: r.actor_name,
    actorRole: r.actor_role,
    action: r.action,
    detail: r.detail,
    createdAt: r.created_at,
  }));
}

export function createStationApplication(
  payload: Ar01FormPayload,
  applicantUserId: number | null = null,
): {
  record: StationApplicationRecord;
  downloadToken: string;
} {
  const db = getAppDb();
  const now = new Date().toISOString();
  const yearBe = new Date().getFullYear() + 543;
  const downloadToken = crypto.randomBytes(24).toString("base64url");
  const tokenHash = hashToken(downloadToken);

  const countRow = db
    .prepare(
      "SELECT COUNT(*) as cnt FROM station_applications WHERE reference_code LIKE ?",
    )
    .get(`AR01-${yearBe}-%`) as { cnt: number };
  const nextSeq = (countRow?.cnt ?? 0) + 1;
  const randomSuffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  const referenceCode = `AR01-${yearBe}-${String(nextSeq).padStart(4, "0")}-${randomSuffix}`;

  db.prepare(`
    INSERT INTO station_applications (
      reference_code, applicant_user_id, download_token_hash, status,
      applicant_name, applicant_callsign, station_province,
      station_type, reason, payload_json, association_json, license_json,
      admin_note, created_at, updated_at
    ) VALUES (?, ?, ?, 'submitted', ?, ?, ?, ?, ?, ?, ?, '{}', '', ?, ?)
  `).run(
    referenceCode,
    applicantUserId,
    tokenHash,
    payload.applicantName,
    payload.applicantCallsign,
    payload.stationProvince,
    payload.stationType,
    payload.reason,
    JSON.stringify(payload),
    JSON.stringify(EMPTY_ASSOCIATION_SECTION),
    now,
    now,
  );

  recordApplicationEvent(
    referenceCode,
    `${payload.applicantName} (${payload.applicantCallsign})`,
    "applicant",
    "submitted",
    `ยื่นแบบคำขอ AR-01 จังหวัด${payload.stationProvince}`,
  );

  const created = db
    .prepare("SELECT * FROM station_applications WHERE reference_code = ?")
    .get(referenceCode) as unknown as DbRow;

  return {
    record: rowToRecord(created),
    downloadToken,
  };
}

export function getStationApplicationByRef(
  referenceCode: string,
): { record: StationApplicationRecord; tokenHash: string } | null {
  const db = getAppDb();
  const row = db
    .prepare("SELECT * FROM station_applications WHERE reference_code = ?")
    .get(referenceCode.trim()) as unknown as DbRow | undefined;
  if (!row) return null;
  return {
    record: rowToRecord(row),
    tokenHash: row.download_token_hash,
  };
}

export function verifyApplicationDownloadToken(
  storedHash: string,
  candidateToken: string | null,
): boolean {
  if (!candidateToken) return false;
  const candidateHash = hashToken(candidateToken);
  const a = Buffer.from(storedHash, "hex");
  const b = Buffer.from(candidateHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function listStationApplications(): StationApplicationRecord[] {
  const db = getAppDb();
  const rows = db
    .prepare("SELECT * FROM station_applications ORDER BY created_at DESC, id DESC")
    .all() as unknown as DbRow[];
  return rows.map(rowToRecord);
}

export function listApplicationsForUser(
  user: SessionUser,
): StationApplicationRecord[] {
  const all = listStationApplications();
  switch (user.role) {
    case "admin":
      return all;
    case "control_association":
      return all.filter((r) =>
        user.assignedProvinces.includes(r.payload.stationProvince),
      );
    case "nbtc_officer":
      return all.filter((r) =>
        [
          "association_approved",
          "nbtc_revision_requested",
          "license_issued",
          "nbtc_rejected",
        ].includes(r.status),
      );
    case "applicant":
    default:
      return all.filter(
        (r) =>
          (typeof user.id === "number" && r.applicantUserId === user.id) ||
          (user.email &&
            r.payload.email.toLowerCase() === user.email.toLowerCase()),
      );
  }
}

export function isApplicationOwnedByUser(
  user: SessionUser,
  record: StationApplicationRecord,
): boolean {
  return (
    (typeof user.id === "number" && record.applicantUserId === user.id) ||
    Boolean(
      user.email &&
        record.payload.email.toLowerCase() === user.email.toLowerCase(),
    )
  );
}

export function canUserViewApplication(
  user: SessionUser,
  record: StationApplicationRecord,
): boolean {
  if (user.role === "admin") return true;
  if (user.role === "control_association") {
    return user.assignedProvinces.includes(record.payload.stationProvince);
  }
  if (user.role === "nbtc_officer") {
    return [
      "association_approved",
      "nbtc_revision_requested",
      "license_issued",
      "nbtc_rejected",
    ].includes(record.status);
  }
  return isApplicationOwnedByUser(user, record);
}

export function updateStationApplicationReview(
  referenceCode: string,
  patch: {
    status?: ApplicationStatus;
    adminNote?: string;
    association?: Partial<Ar01AssociationSection>;
    license?: StationLicenseInfo | null;
  },
): StationApplicationRecord | null {
  const existing = getStationApplicationByRef(referenceCode);
  if (!existing) return null;

  const nextStatus = patch.status ?? existing.record.status;
  const nextAdminNote =
    patch.adminNote !== undefined ? patch.adminNote : existing.record.adminNote;
  const nextAssociation: Ar01AssociationSection = {
    ...existing.record.association,
    ...(patch.association ?? {}),
  };
  const nextLicense =
    patch.license !== undefined ? patch.license : existing.record.license;
  const now = new Date().toISOString();

  const db = getAppDb();
  db.prepare(`
    UPDATE station_applications
    SET status = ?, admin_note = ?, association_json = ?, license_json = ?, updated_at = ?
    WHERE reference_code = ?
  `).run(
    nextStatus,
    nextAdminNote,
    JSON.stringify(nextAssociation),
    JSON.stringify(nextLicense ?? {}),
    now,
    existing.record.referenceCode,
  );

  return getStationApplicationByRef(existing.record.referenceCode)?.record ?? null;
}

/**
 * Applicant revises an application that was returned by NBTC (`nbtc_revision_requested`).
 * Locks stationProvince to the original approved province, preserves Section 9–10
 * Association endorsement, and transitions directly back to `association_approved`
 * (skipping Association re-approval).
 */
export function reviseStationApplicationByApplicant(
  referenceCode: string,
  revisedPayload: Ar01FormPayload,
): StationApplicationRecord | null {
  const existing = getStationApplicationByRef(referenceCode);
  if (!existing || existing.record.status !== "nbtc_revision_requested") {
    return null;
  }

  const lockedPayload: Ar01FormPayload = {
    ...revisedPayload,
    stationProvince: existing.record.payload.stationProvince,
  };
  const now = new Date().toISOString();
  const db = getAppDb();
  db.prepare(`
    UPDATE station_applications
    SET status = 'association_approved',
        applicant_name = ?,
        applicant_callsign = ?,
        station_type = ?,
        reason = ?,
        payload_json = ?,
        admin_note = '',
        updated_at = ?
    WHERE reference_code = ?
  `).run(
    lockedPayload.applicantName,
    lockedPayload.applicantCallsign,
    lockedPayload.stationType,
    lockedPayload.reason,
    JSON.stringify(lockedPayload),
    now,
    existing.record.referenceCode,
  );

  return getStationApplicationByRef(existing.record.referenceCode)?.record ?? null;
}

export function deleteStationApplication(referenceCode: string): boolean {
  const db = getAppDb();
  const res = db
    .prepare("DELETE FROM station_applications WHERE reference_code = ?")
    .run(referenceCode.trim());
  return Number(res.changes) > 0;
}
