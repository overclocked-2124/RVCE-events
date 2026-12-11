import {
  expect,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
} from "playwright/test";

export type RoleSession = { context: BrowserContext; api: APIRequestContext };
export type PlatformError = { error: string };

export async function roleSession(
  browser: Browser,
  baseURL: string,
): Promise<RoleSession> {
  const context = await browser.newContext({ baseURL });
  const api = context.request;
  return { context, api };
}

export async function signInMockStudent(
  session: RoleSession,
  baseURL: string,
  profile = "student",
) {
  const fixtureBase = process.env.RVCE_FIXTURE_BASE_URL ?? baseURL;
  const response = await session.api.get(
    `${fixtureBase}/api/auth/mock?profile=${encodeURIComponent(profile)}&returnTo=/events`,
    { maxRedirects: 0 },
  );
  expect([302, 307]).toContain(response.status());
}

export async function action<T>(
  api: APIRequestContext,
  baseURL: string,
  name: string,
  input: Record<string, unknown> = {},
): Promise<T> {
  const response = await api.post(`${baseURL}/api/platform/${name}`, {
    data: input,
    headers: { "content-type": "application/json" },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok()) {
    throw new Error(
      `${name} failed (${response.status()}): ${(body as PlatformError).error ?? "no error details"}`,
    );
  }
  return body as T;
}

export function futureIso(days = 14) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}
