import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  checkLoginRateLimit,
  clearFailedLogins,
  createAdminSessionToken,
  isAdminConfigured,
  recordFailedLogin,
  verifyAdminPassword,
} from "@/data/admin-auth";
import {
  createUserSessionToken,
  USER_SESSION_COOKIE,
} from "@/data/session";
import { authenticateLocalUser } from "@/data/users-repo";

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
  const limit = checkLoginRateLimit(ip);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `พยายามเข้าสู่ระบบผิดหลายครั้ง กรุณารอ ${Math.ceil(limit.retryAfterSeconds / 60)} นาที`,
      },
      { status: 429 },
    );
  }

  let email = "";
  let password = "";
  try {
    const body = (await request.json()) as { email?: string; password?: string };
    email = typeof body.email === "string" ? body.email.trim() : "";
    password = typeof body.password === "string" ? body.password : "";
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  // 1. Try DB local user login if email provided
  if (email) {
    const user = authenticateLocalUser(email, password);
    if (user) {
      clearFailedLogins(ip);
      const token = createUserSessionToken(user.id);
      const redirectTo =
        user.role === "applicant" ? "/my-applications" : "/admin";
      const response = NextResponse.json({
        ok: true,
        role: user.role,
        redirectTo,
      });
      response.cookies.set(USER_SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 7 * 24 * 60 * 60,
      });
      return response;
    }
  }

  // 2. Break-glass Env Super Admin password fallback (when email is empty or "admin")
  if ((!email || email.toLowerCase() === "admin") && isAdminConfigured()) {
    if (verifyAdminPassword(password)) {
      clearFailedLogins(ip);
      const token = createAdminSessionToken();
      const response = NextResponse.json({
        ok: true,
        role: "admin",
        redirectTo: "/admin",
      });
      response.cookies.set(ADMIN_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 24 * 60 * 60,
      });
      return response;
    }
  }

  recordFailedLogin(ip);
  return NextResponse.json(
    { error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" },
    { status: 401 },
  );
}
