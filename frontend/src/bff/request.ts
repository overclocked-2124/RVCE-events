import { PlatformApiError } from "@/src/lib/platform-api";

/** Rejects mutations originating outside the configured console origin. */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  const url = new URL(request.url);
  const allowed = new Set([url.origin]);
  // Next's development server may canonicalize 127.0.0.1 to localhost.
  const host = request.headers.get("host");
  if (host && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host)) {
    allowed.add(`${url.protocol}//${host}`);
  }
  if (process.env.NEXT_PUBLIC_APP_URL)
    allowed.add(new URL(process.env.NEXT_PUBLIC_APP_URL).origin);
  if (site === "cross-site" || (origin && !allowed.has(origin))) {
    throw new PlatformApiError(
      403,
      "This action must come from the RVCE Events site.",
    );
  }
}

/** Consumes a bounded request body even when the caller omits Content-Length. */
export async function readLimitedBody(
  request: Request,
  limit: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit)
    throw new PlatformApiError(413, "This upload is too large.");
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > limit) {
        await reader.cancel().catch(() => undefined);
        throw new PlatformApiError(413, "This upload is too large.");
      }
      chunks.push(next.value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

/** Uses the last forwarded hop only when the deployment trusts its edge proxy. */
export function clientAddress(request: Request): string {
  if (process.env.APP_TRUST_PROXY !== "true") return "";
  const chain = request.headers.get("x-forwarded-for")?.split(",");
  return chain?.at(-1)?.trim().slice(0, 64) ?? "";
}

/** Maps safe platform failures to a consistent HTTP response. */
export function platformErrorResponse(error: unknown): Response {
  if (error instanceof PlatformApiError) {
    return Response.json(
      { error: error.message },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  }
  console.error(
    "Platform request failed",
    error instanceof Error ? error.name : "UnknownError",
  );
  return Response.json(
    { error: "The platform is temporarily unavailable. Please try again." },
    { status: 500 },
  );
}
