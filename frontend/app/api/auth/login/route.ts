import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { OAUTH_STATE_COOKIE_NAME, OAUTH_STATE_COOKIE_OPTIONS, INSTITUTIONAL_DOMAIN } from "@/src/bff/auth";
import { safeReturnPath } from "@/src/bff/auth/return-path";

export async function GET(request: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const origin = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
  if (!clientId) return NextResponse.redirect(new URL("/auth/error?reason=missing_config", origin));

  const state = randomBytes(24).toString("base64url");
  const nonce = randomBytes(24).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const returnTo = safeReturnPath(request.nextUrl.searchParams.get("returnTo"));

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: new URL("/api/auth/callback/google", origin).href,
    response_type: "code",
    scope: "openid email profile",
    hd: INSTITUTIONAL_DOMAIN,
    prompt: "select_account",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();

  const response = NextResponse.redirect(url);
  response.cookies.set(OAUTH_STATE_COOKIE_NAME, JSON.stringify({ state, nonce, verifier, returnTo }), OAUTH_STATE_COOKIE_OPTIONS);
  return response;
}
