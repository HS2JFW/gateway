import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDecryptedOAuthConfig } from "@/data/config-store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const oauth = getDecryptedOAuthConfig();
  if (!oauth.googleClientId || !oauth.googleClientSecret) {
    return NextResponse.redirect(
      new URL("/login?error=google_not_configured", request.url),
    );
  }

  const state = crypto.randomBytes(16).toString("hex");
  const nextPath = request.nextUrl.searchParams.get("next") || "";
  const redirectUri = `${oauth.publicBaseUrl}/api/auth/google/callback`;

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", oauth.googleClientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("prompt", "select_account");

  const response = NextResponse.redirect(authUrl.toString());
  response.cookies.set("oauth_state", `${state}|${nextPath}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return response;
}
