import { NextRequest, NextResponse } from "next/server";
import { getDecryptedOAuthConfig } from "@/data/config-store";
import {
  createUserSessionToken,
  USER_SESSION_COOKIE,
} from "@/data/session";
import { upsertSocialUser } from "@/data/users-repo";

export const dynamic = "force-dynamic";

function decodeJwtPayload(jwt?: string): { email?: string } {
  if (!jwt) return {};
  try {
    const parts = jwt.split(".");
    if (parts.length < 2) return {};
    return JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8"),
    ) as { email?: string };
  } catch {
    return {};
  }
}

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
    const redirectUri = `${baseUrl}/api/auth/line/callback`;
    const tokenRes = await fetch("https://api.line.me/oauth2/v2.1/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: oauth.lineChannelId,
        client_secret: oauth.lineChannelSecret,
      }),
    });
    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      id_token?: string;
    };
    if (!tokenRes.ok || !tokenData.access_token) {
      return NextResponse.redirect(`${baseUrl}/login?error=line_token_failed`);
    }

    const profileRes = await fetch("https://api.line.me/v2/profile", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = (await profileRes.json()) as {
      userId?: string;
      displayName?: string;
    };
    if (!profile.userId) {
      return NextResponse.redirect(`${baseUrl}/login?error=line_profile_failed`);
    }

    const idPayload = decodeJwtPayload(tokenData.id_token);

    const user = upsertSocialUser({
      provider: "line",
      providerId: profile.userId,
      email: idPayload.email,
      name: profile.displayName || "LINE User",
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
    console.error("[LINE OAuth Callback] Error:", err);
    return NextResponse.redirect(`${baseUrl}/login?error=line_callback_error`);
  }
}
