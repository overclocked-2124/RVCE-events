import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { EventsDirectory } from "@/src/components/events/events-directory";
import type { PlatformEvent } from "@/src/components/events/platform-event";
import { platformCall } from "@/src/bff/clients/platform";

export const metadata: Metadata = {
  title: "Campus events — RVCE Events",
  description:
    "Find workshops, competitions, talks and activities happening across RVCE.",
};

type SearchQuery = Record<string, string | string[] | undefined>;

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<SearchQuery>;
}) {
  const filters = await searchParams;
  let events: PlatformEvent[] = [];
  let failed = false;
  try {
    events = await platformCall<PlatformEvent[]>("event-list");
  } catch {
    failed = true;
  }

  return (
    <main className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-8 sm:pt-12 lg:px-12">
        <nav
          aria-label="Breadcrumb"
          className="mb-6 hidden text-sm text-muted-foreground sm:block"
        >
          <Link
            href="/"
            className="underline-offset-4 hover:text-[var(--foreground)] hover:underline"
          >
            Home
          </Link>
          <span className="px-2" aria-hidden="true">
            /
          </span>
          <span aria-current="page">Events</span>
        </nav>
        <header className="mb-6 grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)] md:gap-6">
          <div>
            <h1 className="max-w-4xl font-display text-[clamp(2.5rem,6vw,5rem)] font-semibold leading-none tracking-[-0.04em]">
              Campus events
            </h1>
          </div>
          <p className="max-w-md text-sm leading-6 text-[var(--muted-foreground)] md:justify-self-end">
            Browse workshops, talks, competitions, and meetups hosted at RVCE.
          </p>
        </header>
        {failed ? (
          <section
            role="status"
            className="border-y border-[var(--border)] py-12"
          >
            <h2 className="font-display text-3xl">
              The event board is taking a moment.
            </h2>
            <p className="mt-3 max-w-lg text-sm leading-6 text-[var(--muted-foreground)]">
              We couldn’t load events just now. Refresh the page in a little
              while.
            </p>
            <Link
              href="/events"
              className="mt-5 inline-flex min-h-11 items-center gap-2 border-b border-[var(--border-strong)] text-sm"
            >
              Try again <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </section>
        ) : (
          <EventsDirectory events={events} initialSearchParams={filters} />
        )}
      </div>
    </main>
  );
}
