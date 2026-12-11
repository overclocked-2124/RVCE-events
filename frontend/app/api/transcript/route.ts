import { NextRequest, NextResponse } from "next/server";

import { getSession } from "@/src/bff/auth";
import { platformCall } from "@/src/bff/clients/platform";
import { createTranscriptPdf, transcriptFilename } from "@/src/bff/transcript";
import type { TranscriptSnapshot } from "@/src/components/aicte/aicte-types";
import { PlatformApiError } from "@/src/lib/platform-api";
import { assertSameOrigin, platformErrorResponse } from "@/src/bff/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
  } catch (error) {
    return platformErrorResponse(error);
  }
  const user = await getSession();
  if (!user)
    return NextResponse.json(
      { error: "Sign in to download your transcript." },
      { status: 401 },
    );
  if (user.role !== "student")
    return NextResponse.json(
      { error: "Student access is required." },
      { status: 403 },
    );

  try {
    const snapshot = await platformCall<TranscriptSnapshot>(
      "transcript-create",
      {},
      { user },
    );
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
    const verificationUrl = new URL(
      `/verify/transcript/${encodeURIComponent(snapshot.hash)}`,
      baseUrl,
    ).toString();
    const pdf = await createTranscriptPdf(snapshot, verificationUrl);
    return new NextResponse(Buffer.from(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${transcriptFilename(snapshot)}"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof PlatformApiError) return platformErrorResponse(error);
    return platformErrorResponse(error);
  }
}
