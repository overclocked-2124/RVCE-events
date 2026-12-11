import type { Metadata } from "next";
import { ClubDirectory } from "@/src/components/club/club-microsite";
import type { PublicClub } from "@/src/components/club/club-public-types";
import { platformCall } from "@/src/bff/clients/platform";

export const metadata: Metadata = {
  title: "Campus clubs — RVCE Events",
  description: "Explore RVCE clubs and their upcoming campus events.",
};

export default async function ClubsPage() {
  let clubs: PublicClub[] = [];
  try {
    clubs = await platformCall<PublicClub[]>("club-public-list");
  } catch {
    return (
      <main className="min-h-[60vh] bg-[var(--bg-cobalt)] px-4 py-16 text-[var(--text-blush)] sm:px-8">
        <section role="status" className="mx-auto max-w-3xl border-y border-[var(--border-blush)] py-8">
          <h1 className="font-aalto text-4xl">Club pages are unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-[var(--text-blush-muted)]">We could not load the club directory just now. Refresh the page in a little while.</p>
        </section>
      </main>
    );
  }
  return <ClubDirectory clubs={clubs} />;
}
