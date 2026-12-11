import { NextResponse } from "next/server";
import {
  getSession,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  createSessionToken,
  type SessionUser,
} from "@/src/bff/auth";
import { assertAssetReferences } from "@/src/bff/assets";
import { platformCall } from "@/src/bff/clients/platform";
import {
  assertSameOrigin,
  clientAddress,
  platformErrorResponse,
  readLimitedBody,
} from "@/src/bff/request";
import { PlatformApiError } from "@/src/lib/platform-api";

const publicActions = new Set([
  "event-list",
  "event-detail",
  "catalog-options",
  "club-login",
  "club-recovery",
  "club-reset",
  "club-public-list",
  "club-public-detail",
  "admin-login",
  "scanner-login",
  "transcript-verify",
]);
const sessionRoles = new Map([
  ["club-login", "club"],
  ["admin-login", "admin"],
  ["scanner-login", "scanner"],
]);

function isRecord(input: unknown): input is Record<string, unknown> {
  return Boolean(input && typeof input === "object" && !Array.isArray(input));
}

export async function POST(
  request: Request,
  context: { params: Promise<{ action: string }> },
) {
  try {
    assertSameOrigin(request);
    if (!request.headers.get("content-type")?.startsWith("application/json")) {
      throw new PlatformApiError(415, "This action requires JSON.");
    }
    const [{ action }, user] = await Promise.all([
      context.params,
      getSession(),
    ]);
    // Internal authorization checks are callable only from server-side handlers.
    if (
      !/^(?:profile-(?:get|save)|ticket-(?:register|list|cancel)|event-(?:list|detail)|catalog-options|club-[a-z-]+|scanner-(?:login|status|check-in)|ledger-me|transcript-(?:create|verify)|feedback-(?:status|submit)|counselor-[a-z-]+|admin-[a-z-]+)$/.test(
        action,
      )
    ) {
      throw new PlatformApiError(404, "This action is unavailable.");
    }
    if (!user && !publicActions.has(action))
      throw new PlatformApiError(401, "Sign in to continue.");

    const bytes = await readLimitedBody(request, 128 * 1024);
    let input: unknown;
    try {
      input = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      throw new PlatformApiError(400, "The request could not be read.");
    }
    if (!isRecord(input))
      throw new PlatformApiError(400, "The request must be an object.");
    await assertAssetReferences(action, input, user);

    const role = sessionRoles.get(action);
    const output = await platformCall<unknown>(action, input, {
      user: role ? null : user,
      ipAddress: clientAddress(request),
    });
    const headers = { "Cache-Control": "no-store" };
    if (role) {
      if (
        !isRecord(output) ||
        output.role !== role ||
        typeof output.id !== "string" ||
        typeof output.name !== "string"
      ) {
        throw new PlatformApiError(
          502,
          "The platform could not establish a session.",
        );
      }
      const session: SessionUser = {
        id: output.id,
        email: typeof output.email === "string" ? output.email : "",
        name: output.name,
        role,
        hd: "",
        sessionVersion:
          typeof output.sessionVersion === "string"
            ? output.sessionVersion
            : "",
      };
      const response = NextResponse.json(
        { id: session.id, name: session.name, email: session.email, role },
        { headers },
      );
      const hours = role === "scanner" ? 8 : 12;
      response.cookies.set(
        SESSION_COOKIE_NAME,
        await createSessionToken(session, `${hours}h`),
        {
          ...SESSION_COOKIE_OPTIONS,
          maxAge: hours * 3600,
        },
      );
      return response;
    }
    return NextResponse.json(output, { headers });
  } catch (error) {
    return platformErrorResponse(error);
  }
}
