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
    <main className="min-h-screen bg-[var(--bg-cobalt)] text-[var(--text-blush)]">
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-8 sm:pt-12 lg:px-12">
        <nav
          aria-label="Breadcrumb"
          className="mb-10 hidden text-sm text-[var(--text-blush-muted)] sm:block"
        >
          <Link
            href="/"
            className="underline-offset-4 hover:text-[var(--text-blush)] hover:underline"
          >
            Home
          </Link>
          <span className="px-2" aria-hidden="true">
            /
          </span>
          <span aria-current="page">Events</span>
        </nav>
        <header className="mb-9 grid items-end gap-6 border-b border-[var(--border-blush)] pb-8 md:grid-cols-[minmax(0,1fr)_minmax(16rem,24rem)]">
          <div>
            <h1 className="mt-3 max-w-4xl font-aalto text-6xl leading-[0.88] sm:text-7xl lg:text-8xl">
              Find a campus event
            </h1>
          </div>
          <p className="max-w-md text-sm leading-6 text-[var(--text-blush-muted)] md:justify-self-end">
            Workshops, competitions, talks and student-run events—all in one
            place. Find an event, check the details and save your seat.
          </p>
        </header>
        {failed ? (
          <section
            role="status"
            className="border-y border-[var(--border-blush)] py-12"
          >
            <h2 className="font-aalto text-3xl">
              The event board is taking a moment.
            </h2>
            <p className="mt-3 max-w-lg text-sm leading-6 text-[var(--text-blush-muted)]">
              We couldn’t load events just now. Refresh the page in a little
              while.
            </p>
            <Link
              href="/events"
              className="mt-5 inline-flex min-h-11 items-center gap-2 border-b border-[var(--border-blush-strong)] text-sm"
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
