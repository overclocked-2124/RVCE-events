import type { Metadata } from "next";

import { platformCall } from "@/src/bff/clients/platform";
import { TranscriptVerification } from "@/src/components/aicte/transcript-verification";
import type { PublicTranscriptVerification } from "@/src/components/aicte/aicte-types";
import { PlatformApiError } from "@/src/lib/platform-api";

export const metadata: Metadata = {
  title: "Verify transcript | RVCE Events",
  description: "Verify an issued RVCE AICTE activity points transcript.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function VerifyTranscriptPage({
  params,
}: PageProps<"/verify/transcript/[hash]">) {
  const { hash } = await params;
  if (!hash || hash.length > 512)
    return <TranscriptVerification status="not_found" />;

  let verification: PublicTranscriptVerification | undefined;
  let status: "verified" | "not_found" | "error" = "verified";
  try {
    verification = await platformCall<PublicTranscriptVerification>(
      "transcript-verify",
      { hash },
      { user: null },
    );
  } catch (error) {
    if (error instanceof PlatformApiError && error.status === 404) {
      status = "not_found";
    } else {
      status = "error";
    }
  }
  return <TranscriptVerification status={status} verification={verification} />;
}
