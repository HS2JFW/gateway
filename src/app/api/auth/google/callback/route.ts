import { NextRequest, NextResponse } from "next/server";
import { getDecryptedOAuthConfig } from "@/data/config-store";
import {
  createUserSessionToken,
  USER_SESSION_COOKIE,
} from "@/data/session";
import { upsertSocialUser } from "@/data/users-repo";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const oauth = getDecryptedOAuthConfig();
  const baseUrl = oauth.publicBaseUrl;
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const savedCookie = request.cookies.get("oauth_state")?.value || "";
  const [savedState, nextPath] = savedCookie.split("|");

  if (!code || !state || state !== savedState) {
    return NextResponse.redirect(`${baseUrl}/login?error=oauth_state_mismatch`);
  }

  try {
    const redirectUri = `${baseUrl}/api/auth/google/callback`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: oauth.googleClientId,
        client_secret: oauth.googleClientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });
    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenRes.ok || !tokenData.access_token) {
      return NextResponse.redirect(`${baseUrl}/login?error=google_token_failed`);
    }

    const userRes = await fetch(
      "https://www.googleapis.com/oauth2/v3/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      },
    );
    const profile = (await userRes.json()) as {
      sub?: string;
      email?: string;
      name?: string;
    };

    if (!profile.sub) {
      return NextResponse.redirect(`${baseUrl}/login?error=google_profile_failed`);
    }

    const user = upsertSocialUser({
      provider: "google",
      providerId: profile.sub,
      email: profile.email,
      name: profile.name || profile.email || "Google User",
    });

    if (!user.active) {
      return NextResponse.redirect(`${baseUrl}/login?error=account_disabled`);
    }

    const defaultDest =
      user.role === "applicant" ? "/my-applications" : "/admin";
    const safeNext =
      nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
        ? nextPath
        : defaultDest;

    const response = NextResponse.redirect(`${baseUrl}${safeNext}`);
    response.cookies.set(USER_SESSION_COOKIE, createUserSessionToken(user.id), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
    response.cookies.set("oauth_state", "", { path: "/", maxAge: 0 });
    return response;
  } catch (err) {
    console.error("[Google OAuth Callback] Error:", err);
    return NextResponse.redirect(`${baseUrl}/login?error=google_callback_error`);
  }
}
