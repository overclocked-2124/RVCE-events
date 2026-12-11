import { createRemoteJWKSet, jwtVerify } from "jose";
import { NextRequest, NextResponse } from "next/server";
import {
  OAUTH_STATE_COOKIE_NAME, SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS, createSessionToken,
  validateInstitutionalEmail, INSTITUTIONAL_DOMAIN, type GoogleTokenResponse, type GoogleUserPayload, type SessionUser,
} from "@/src/bff/auth";
import { safeReturnPath } from "@/src/bff/auth/return-path";
import { platformCall } from "@/src/bff/clients/platform";

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
type OAuthState = { state: string; nonce: string; verifier: string; returnTo: string };

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const origin = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
  const end = (destination: string) => {
    const response = NextResponse.redirect(new URL(destination, origin));
    response.cookies.delete(OAUTH_STATE_COOKIE_NAME);
    return response;
  };
  if (params.has("error")) {
    return end(params.get("error") === "access_denied" ? "/auth/error?reason=access_denied" : "/auth/error?reason=oauth_failed");
  }
  let session: OAuthState | null = null;
  try {
    const cookie = request.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value;
    if (cookie) session = JSON.parse(cookie) as OAuthState;
  } catch {
    return end("/auth/error?reason=invalid_state");
  }
  if (!session?.state || !session.nonce || !session.verifier || session.state !== params.get("state")) {
    return end("/auth/error?reason=invalid_state");
  }
  const code = params.get("code");
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return end("/auth/error?reason=missing_config");
  if (!code) return end("/auth/error?reason=oauth_failed");

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        code, client_id: clientId, client_secret: clientSecret,
        code_verifier: session.verifier,
        redirect_uri: new URL("/api/auth/callback/google", origin).href,
        grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!tokenResponse.ok) return end("/auth/error?reason=oauth_failed");
    const tokens = await tokenResponse.json() as GoogleTokenResponse;
    const { payload } = await jwtVerify<GoogleUserPayload>(tokens.id_token, googleKeys, {
      algorithms: ["RS256"],
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: clientId,
    });
    const validation = validateInstitutionalEmail(payload.email, payload.hd);
    if (payload.nonce !== session.nonce || !payload.sub || payload.email_verified !== true || !validation.valid) {
      return end("/auth/error?reason=unauthorized_domain");
    }
    const identity: SessionUser = {
      id: payload.sub,
      email: payload.email.toLowerCase(),
      name: payload.name || payload.email.split("@")[0],
      picture: payload.picture,
      hd: INSTITUTIONAL_DOMAIN,
      role: "student",
    };
    // Only institutional accounts designated in the platform can acquire faculty privileges.
    const profile = await platformCall<{ role: string }>("profile-get", {}, { user: identity });
    if (profile.role === "faculty") identity.role = "faculty";
    const response = end(safeReturnPath(session.returnTo));
    response.cookies.set(SESSION_COOKIE_NAME, await createSessionToken(identity), SESSION_COOKIE_OPTIONS);
    return response;
  } catch {
    return end("/auth/error?reason=oauth_failed");
  }
}
