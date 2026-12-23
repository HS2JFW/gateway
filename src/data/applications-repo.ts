import crypto from "crypto";
import path from "path";
import { DatabaseSync } from "node:sqlite";
import {
  EMPTY_ASSOCIATION_SECTION,
  type ApplicationStatus,
  type Ar01AssociationSection,
  type Ar01FormPayload,
  type StationApplicationRecord,
} from "@/domain/ar01-types";
import { ensureDataDir, getDataDir } from "./data-dir";

let dbInstance: DatabaseSync | null = null;
let dbInstancePath = "";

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

function getDbPath(): string {
  return path.join(getDataDir(), "gateway.db");
}

function getDb(): DatabaseSync {
  const targetPath = getDbPath();
  if (dbInstance && dbInstancePath === targetPath) {
    return dbInstance;
  }
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore close error
    }
  }

  ensureDataDir();
  const db = new DatabaseSync(targetPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS station_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference_code TEXT NOT NULL UNIQUE,
      download_token_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      applicant_name TEXT NOT NULL,
      applicant_callsign TEXT NOT NULL,
      station_province TEXT NOT NULL,
      station_type TEXT NOT NULL,
      reason TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      association_json TEXT NOT NULL,
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_station_apps_created ON station_applications(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_station_apps_status ON station_applications(status);
  `);

  dbInstance = db;
  dbInstancePath = targetPath;
  return db;
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

interface DbRow {
  id: number;
  reference_code: string;
  download_token_hash: string;
  status: string;
  payload_json: string;
  association_json: string;
  admin_note: string;
  created_at: string;
  updated_at: string;
}

function rowToRecord(row: DbRow): StationApplicationRecord {
  const payload = JSON.parse(row.payload_json) as Ar01FormPayload;
  const association = {
    ...EMPTY_ASSOCIATION_SECTION,
    ...(JSON.parse(row.association_json) as Partial<Ar01AssociationSection>),
  };
  const status = (
    ["pending", "reviewing", "approved", "rejected"].includes(row.status)
      ? row.status
      : "pending"
  ) as ApplicationStatus;

  return {
    id: row.id,
    referenceCode: row.reference_code,
    status,
    payload,
    association,
    adminNote: row.admin_note ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createStationApplication(payload: Ar01FormPayload): {
  record: StationApplicationRecord;
  downloadToken: string;
} {
  const db = getDb();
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

  const stmt = db.prepare(`
    INSERT INTO station_applications (
      reference_code, download_token_hash, status,
      applicant_name, applicant_callsign, station_province,
      station_type, reason, payload_json, association_json,
      admin_note, created_at, updated_at
    ) VALUES (?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
  `);

  stmt.run(
    referenceCode,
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
  const db = getDb();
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
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM station_applications ORDER BY created_at DESC, id DESC")
    .all() as unknown as DbRow[];
  return rows.map(rowToRecord);
}

export function updateStationApplicationReview(
  referenceCode: string,
  patch: {
    status?: ApplicationStatus;
    adminNote?: string;
    association?: Partial<Ar01AssociationSection>;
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
  const now = new Date().toISOString();

  const db = getDb();
  db.prepare(`
    UPDATE station_applications
    SET status = ?, admin_note = ?, association_json = ?, updated_at = ?
    WHERE reference_code = ?
  `).run(
    nextStatus,
    nextAdminNote,
    JSON.stringify(nextAssociation),
    now,
    existing.record.referenceCode,
  );

  return getStationApplicationByRef(existing.record.referenceCode)?.record ?? null;
}

export function deleteStationApplication(referenceCode: string): boolean {
  const db = getDb();
  const res = db
    .prepare("DELETE FROM station_applications WHERE reference_code = ?")
    .run(referenceCode.trim());
  return Number(res.changes) > 0;
}
