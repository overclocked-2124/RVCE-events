import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ClubMicrosite } from "@/src/components/club/club-microsite";
import type { PublicClubDetail } from "@/src/components/club/club-public-types";
import { platformCall } from "@/src/bff/clients/platform";
import { PlatformApiError } from "@/src/lib/platform-api";

type Props = { params: Promise<{ slug: string }> };

async function getClub(slug: string) {
  return platformCall<PublicClubDetail>("club-public-detail", { slug });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  try {
    const club = await getClub(slug);
    return {
      title: `${club.name} — RVCE Events`,
      description: club.shortDescription || `Events and updates from ${club.name}.`,
      openGraph: { type: "website", title: club.name, description: club.shortDescription || `Events and updates from ${club.name}.` },
    };
  } catch {
    return { title: "RVCE clubs" };
  }
}

export default async function ClubPage({ params }: Props) {
  const { slug } = await params;
  let club: PublicClubDetail;
  try {
    club = await getClub(slug);
  } catch (error) {
    if (error instanceof PlatformApiError && error.status === 404) notFound();
    return (
      <main className="min-h-[60vh] bg-[var(--bg-cobalt)] px-4 py-16 text-[var(--text-blush)] sm:px-8">
        <section role="status" className="mx-auto max-w-3xl border-y border-[var(--border-blush)] py-8">
          <h1 className="font-aalto text-4xl">Club page is unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-[var(--text-blush-muted)]">We could not load this club page just now. Refresh the page in a little while.</p>
        </section>
      </main>
    );
  }
  return <ClubMicrosite club={club} />;
}
