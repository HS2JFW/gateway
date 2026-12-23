import crypto from "crypto";
import {
  USER_ROLE_LABELS,
  type AuthProvider,
  type UserRecord,
  type UserRole,
} from "@/domain/user-types";
import { getAppDb } from "./db";

export { USER_ROLE_LABELS, type AuthProvider, type UserRecord, type UserRole };

interface DbUserRow {
  id: number;
  email: string | null;
  name: string;
  callsign: string;
  password_hash: string | null;
  role: string;
  provider: string;
  provider_id: string | null;
  assigned_provinces_json: string;
  association_name: string;
  association_email: string;
  active: number;
  created_at: string;
  updated_at: string;
}

function rowToUser(row: DbUserRow): UserRecord {
  let assignedProvinces: string[] = [];
  try {
    const parsed = JSON.parse(row.assigned_provinces_json);
    if (Array.isArray(parsed)) {
      assignedProvinces = parsed.map(String);
    }
  } catch {
    assignedProvinces = [];
  }

  const role = (
    ["admin", "nbtc_officer", "control_association", "applicant"].includes(
      row.role,
    )
      ? row.role
      : "applicant"
  ) as UserRole;

  const provider = (
    ["local", "google", "line"].includes(row.provider) ? row.provider : "local"
  ) as AuthProvider;

  return {
    id: row.id,
    email: row.email ?? "",
    name: row.name,
    callsign: row.callsign ?? "",
    role,
    provider,
    providerId: row.provider_id,
    assignedProvinces,
    associationName: row.association_name ?? "",
    associationEmail: row.association_email ?? "",
    active: row.active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(
  password: string,
  storedHash: string | null,
): boolean {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(keyHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function getUserById(id: number): UserRecord | null {
  const db = getAppDb();
  const row = db
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(id) as unknown as DbUserRow | undefined;
  return row ? rowToUser(row) : null;
}

export function getUserByEmail(email: string): UserRecord | null {
  const clean = email.trim().toLowerCase();
  if (!clean) return null;
  const db = getAppDb();
  const row = db
    .prepare("SELECT * FROM users WHERE lower(email) = ?")
    .get(clean) as unknown as DbUserRow | undefined;
  return row ? rowToUser(row) : null;
}

/**
 * Self-provisions a user on first Google or LINE login with role = 'applicant'.
 * If the account already exists (by provider+providerId or matching email),
 * preserves their existing role & assigned provinces.
 */
export function upsertSocialUser(input: {
  provider: "google" | "line";
  providerId: string;
  email?: string;
  name: string;
}): UserRecord {
  const db = getAppDb();
  const now = new Date().toISOString();
  const cleanEmail = input.email?.trim().toLowerCase() || "";

  // 1. Match by (provider, provider_id)
  const byProvider = db
    .prepare("SELECT * FROM users WHERE provider = ? AND provider_id = ?")
    .get(input.provider, input.providerId) as unknown as DbUserRow | undefined;

  if (byProvider) {
    db.prepare(
      "UPDATE users SET name = ?, email = CASE WHEN ? != '' THEN ? ELSE email END, updated_at = ? WHERE id = ?",
    ).run(input.name || byProvider.name, cleanEmail, cleanEmail, now, byProvider.id);
    return getUserById(byProvider.id)!;
  }

  // 2. Match by existing email (if Admin pre-created an account with that email)
  if (cleanEmail) {
    const byEmail = db
      .prepare("SELECT * FROM users WHERE lower(email) = ?")
      .get(cleanEmail) as unknown as DbUserRow | undefined;
    if (byEmail) {
      db.prepare(
        "UPDATE users SET provider = ?, provider_id = ?, name = COALESCE(NULLIF(name, ''), ?), updated_at = ? WHERE id = ?",
      ).run(input.provider, input.providerId, input.name, now, byEmail.id);
      return getUserById(byEmail.id)!;
    }
  }

  // 3. First-time login -> always create as 'applicant'
  const res = db
    .prepare(`
      INSERT INTO users (
        email, name, callsign, password_hash, role,
        provider, provider_id, assigned_provinces_json,
        association_name, association_email, active, created_at, updated_at
      ) VALUES (?, ?, '', NULL, 'applicant', ?, ?, '[]', '', '', 1, ?, ?)
    `)
    .run(
      cleanEmail || null,
      input.name.trim() || "ผู้ใช้งาน",
      input.provider,
      input.providerId,
      now,
      now,
    );

  return getUserById(Number(res.lastInsertRowid))!;
}

export function createLocalUser(input: {
  email: string;
  name: string;
  password: string;
  callsign?: string;
  role?: UserRole;
  assignedProvinces?: string[];
  associationName?: string;
  associationEmail?: string;
}): UserRecord {
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("กรุณาระบุอีเมลที่ถูกต้อง");
  }
  if (!input.password || input.password.length < 6) {
    throw new Error("รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร");
  }
  if (getUserByEmail(cleanEmail)) {
    throw new Error("อีเมลนี้มีอยู่ในระบบแล้ว");
  }

  const db = getAppDb();
  const now = new Date().toISOString();
  const res = db
    .prepare(`
      INSERT INTO users (
        email, name, callsign, password_hash, role,
        provider, provider_id, assigned_provinces_json,
        association_name, association_email, active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'local', NULL, ?, ?, ?, 1, ?, ?)
    `)
    .run(
      cleanEmail,
      input.name.trim() || cleanEmail,
      (input.callsign ?? "").trim().toUpperCase(),
      hashPassword(input.password),
      input.role ?? "applicant",
      JSON.stringify(input.assignedProvinces ?? []),
      (input.associationName ?? "").trim(),
      (input.associationEmail ?? cleanEmail).trim().toLowerCase(),
      now,
      now,
    );

  return getUserById(Number(res.lastInsertRowid))!;
}

export function authenticateLocalUser(
  email: string,
  password: string,
): UserRecord | null {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) return null;
  const db = getAppDb();
  const row = db
    .prepare("SELECT * FROM users WHERE lower(email) = ? AND active = 1")
    .get(cleanEmail) as unknown as DbUserRow | undefined;
  if (!row) return null;
  if (!verifyPasswordHash(password, row.password_hash)) return null;
  return rowToUser(row);
}

export function listUsers(): UserRecord[] {
  const db = getAppDb();
  const rows = db
    .prepare("SELECT * FROM users ORDER BY created_at DESC, id DESC")
    .all() as unknown as DbUserRow[];
  return rows.map(rowToUser);
}

export function updateUserByAdmin(
  id: number,
  patch: {
    name?: string;
    email?: string;
    callsign?: string;
    role?: UserRole;
    assignedProvinces?: string[];
    associationName?: string;
    associationEmail?: string;
    active?: boolean;
    newPassword?: string;
  },
): UserRecord | null {
  const existing = getUserById(id);
  if (!existing) return null;

  const db = getAppDb();
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE users
    SET
      name = ?,
      email = ?,
      callsign = ?,
      role = ?,
      assigned_provinces_json = ?,
      association_name = ?,
      association_email = ?,
      active = ?,
      updated_at = ?
    WHERE id = ?
  `).run(
    patch.name !== undefined ? patch.name.trim() || existing.name : existing.name,
    patch.email !== undefined
      ? patch.email.trim().toLowerCase() || null
      : existing.email || null,
    patch.callsign !== undefined
      ? patch.callsign.trim().toUpperCase()
      : existing.callsign,
    patch.role ?? existing.role,
    JSON.stringify(patch.assignedProvinces ?? existing.assignedProvinces),
    patch.associationName !== undefined
      ? patch.associationName.trim()
      : existing.associationName,
    patch.associationEmail !== undefined
      ? patch.associationEmail.trim().toLowerCase()
      : existing.associationEmail,
    patch.active !== undefined ? (patch.active ? 1 : 0) : existing.active ? 1 : 0,
    now,
    id,
  );

  if (patch.newPassword && patch.newPassword.length >= 6) {
    db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").run(
      hashPassword(patch.newPassword),
      now,
      id,
    );
  }

  return getUserById(id);
}

export function deleteUser(id: number): boolean {
  const db = getAppDb();
  const res = db.prepare("DELETE FROM users WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}

export function findAssociationsForProvince(province: string): UserRecord[] {
  const target = province.trim();
  if (!target) return [];
  return listUsers().filter(
    (u) =>
      u.active &&
      u.role === "control_association" &&
      u.assignedProvinces.includes(target),
  );
}

export function findActiveNbtcOfficers(): UserRecord[] {
  return listUsers().filter((u) => u.active && u.role === "nbtc_officer");
}
