import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, RefreshCw } from "lucide-react";

import { getSession } from "@/src/bff/auth";
import { platformCall } from "@/src/bff/clients/platform";
import { AictePortfolio } from "@/src/components/aicte/aicte-portfolio";
import type { AicteLedgerSnapshot } from "@/src/components/aicte/aicte-types";
import { PlatformApiError } from "@/src/lib/platform-api";

export const metadata: Metadata = {
  title: "Activity points | RVCE Events",
  description: "View your verified AICTE activity points and event record.",
};

export const dynamic = "force-dynamic";

export default async function AicteProfilePage() {
  const user = await getSession();
  if (!user) redirect("/api/auth/login?returnTo=%2Fprofile%2Faicte");
  if (user.role !== "student") redirect("/");

  let snapshot: AicteLedgerSnapshot | null = null;
  let loadError: unknown;
  try {
    snapshot = await platformCall<AicteLedgerSnapshot>(
      "ledger-me",
      {},
      { user },
    );
  } catch (error) {
    loadError = error;
  }
  if (loadError || !snapshot) {
    const message =
      loadError instanceof PlatformApiError && loadError.status < 500
        ? loadError.message
        : "Your activity record is temporarily unavailable. Please try again.";
    return (
      <main className="min-h-screen bg-[var(--bg-cobalt)] px-4 py-16 text-[var(--text-blush)] sm:px-6">
        <section className="mx-auto max-w-2xl">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm text-[var(--text-blush-muted)] underline-offset-4 hover:text-[var(--text-blush)] hover:underline"
          >
            <ArrowLeft aria-hidden="true" className="size-4" /> RVCE Events
          </Link>
          <h1 className="mt-12 font-aalto text-4xl">
            Activity record unavailable
          </h1>
          <p className="mt-4 max-w-lg text-sm leading-6 text-[var(--text-blush-muted)]">
            {message}
          </p>
          <Link
            href="/profile/aicte"
            className="mt-6 inline-flex items-center gap-2 text-sm underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-blush-strong)]"
          >
            <RefreshCw aria-hidden="true" className="size-4" /> Try again
          </Link>
        </section>
      </main>
    );
  }
  return <AictePortfolio snapshot={snapshot} />;
}
