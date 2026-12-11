import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { EventGrid } from "@/src/components/events/event-grid";
import type { EventCardProps } from "@/src/components/events/event-card";
import type { PlatformEvent } from "@/src/components/events/platform-event";
import { platformCall } from "@/src/bff/clients/platform";

export const metadata: Metadata = {
  title: "RVCE Events — What’s on campus",
  description: "Discover and register for events happening across RVCE.",
};

function toCard(event: PlatformEvent): EventCardProps {
  const start = new Date(event.startTime);
  return {
    title: event.title,
    club: event.clubName,
    date: new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(start),
    time: new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      minute: "2-digit",
    }).format(start),
    venue: event.venueName,
    category: event.category,
    points: event.aicteEligible ? event.aictePoints : 0,
    price: event.isPaid ? `₹${event.feeAmount}` : "Free",
    imageUrl: event.coverImageUrl || undefined,
    href: `/events/${event.slug}`,
  };
}

export default async function HomePage() {
  let events: PlatformEvent[] = [];
  let failed = false;
  try {
    events = await platformCall<PlatformEvent[]>("event-list");
  } catch {
    failed = true;
  }

  return (
    <main className="min-h-screen bg-[var(--bg-cobalt)] text-[var(--text-blush)]">
      <section className="mx-auto max-w-7xl px-4 pb-14 pt-12 sm:px-8 sm:pb-20 sm:pt-16 lg:px-12">
        <p className="font-[var(--font-space-grotesk)] text-sm text-[var(--text-blush-muted)]">
          A noticeboard for campus life
        </p>
        <div className="mt-5 grid gap-7 border-b border-[var(--border-blush)] pb-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,0.7fr)] lg:items-end lg:pb-14">
          <h1 className="max-w-5xl font-aalto text-7xl leading-[0.85] sm:text-8xl lg:text-[9rem]">
            Make room for something new.
          </h1>
          <div className="max-w-md lg:justify-self-end">
            <p className="text-base leading-7 text-[var(--text-blush-muted)]">
              Meet your people, learn something unexpected, or put an idea into
              motion. See what students and clubs are putting on at RVCE.
            </p>
            <Link
              href="/events"
              className="mt-6 inline-flex min-h-12 items-center gap-3 bg-[var(--text-blush)] px-5 font-medium text-[var(--bg-cobalt)] hover:bg-[var(--text-blush-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-blush-strong)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-cobalt)]"
            >
              Find an event <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-4 py-8">
          <div>
            <p className="font-[var(--font-space-grotesk)] text-sm text-[var(--text-blush-muted)]">
              On the board
            </p>
            <h2 className="mt-2 font-aalto text-4xl sm:text-5xl">
              Coming up at RVCE
            </h2>
          </div>
          <Link
            href="/events"
            className="inline-flex min-h-10 items-center gap-2 text-sm underline underline-offset-4"
          >
            See all events <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
        {failed ? (
          <section
            role="status"
            className="border-y border-[var(--border-blush)] py-8"
          >
            <p className="max-w-xl text-sm leading-6 text-[var(--text-blush-muted)]">
              The event board could not load just now. Open the full event
              listing to try again.
            </p>
            <Link
              href="/events"
              className="mt-4 inline-flex min-h-10 items-center gap-2 underline underline-offset-4"
            >
              Open the event board{" "}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </section>
        ) : (
          <EventGrid
            events={events.slice(0, 3).map(toCard)}
            emptyStateTitle="The board is ready for new events"
            emptyStateDescription="Check back soon, or browse the full calendar to discover what’s coming up."
          />
        )}
      </section>
    </main>
  );
}
