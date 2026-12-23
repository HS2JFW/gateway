import crypto from "crypto";
import { cookies } from "next/headers";
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from "./admin-auth";
import { getUserById, type UserRecord, type UserRole } from "./users-repo";

export const USER_SESSION_COOKIE = "gatewaymap_user_session";
const USER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface SessionUser {
  id: number | "env-admin";
  email: string;
  name: string;
  callsign: string;
  role: UserRole;
  assignedProvinces: string[];
  associationName: string;
  associationEmail: string;
}

function getSigningSecret(): string {
  return (
    process.env.ADMIN_SECRET?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    "gatewaymap-session-secret"
  );
}

export function createUserSessionToken(userId: number): string {
  const exp = Date.now() + USER_SESSION_TTL_MS;
  const nonce = crypto.randomBytes(12).toString("hex");
  const payload = `u.${userId}.${exp}.${nonce}`;
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyUserSessionToken(token: string | undefined): number | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 5 || parts[0] !== "u") return null;
  const [, uidStr, expStr, nonce, sig] = parts;
  const uid = Number(uidStr);
  const exp = Number(expStr);
  if (!Number.isInteger(uid) || !Number.isFinite(exp) || exp < Date.now()) {
    return null;
  }

  const payload = `u.${uidStr}.${expStr}.${nonce}`;
  const expected = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return uid;
}

function userRecordToSession(user: UserRecord): SessionUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    callsign: user.callsign,
    role: user.role,
    assignedProvinces: user.assignedProvinces,
    associationName: user.associationName,
    associationEmail: user.associationEmail,
  };
}

export async function getCurrentSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();

  // 1. Check DB User session cookie
  const userToken = cookieStore.get(USER_SESSION_COOKIE)?.value;
  const uid = verifyUserSessionToken(userToken);
  if (uid !== null) {
    const user = getUserById(uid);
    if (user && user.active) {
      return userRecordToSession(user);
    }
  }

  // 2. Fallback to break-glass Env Super Admin cookie
  const adminToken = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (verifyAdminSessionToken(adminToken)) {
    return {
      id: "env-admin",
      email: "",
      name: "System Administrator",
      callsign: "",
      role: "admin",
      assignedProvinces: [],
      associationName: "",
      associationEmail: "",
    };
  }

  return null;
}
