import { NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME } from "@/data/admin-auth";
import { USER_SESSION_COOKIE } from "@/data/session";

export const dynamic = "force-dynamic";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  for (const name of [USER_SESSION_COOKIE, ADMIN_COOKIE_NAME]) {
    response.cookies.set(name, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
  }
  return response;
}
