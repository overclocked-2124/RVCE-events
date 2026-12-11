import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, MapPin } from "lucide-react";
import { EventGrid } from "@/src/components/events/event-grid";
import type { EventCardProps } from "@/src/components/events/event-card";
import {
  eventDateRangeLabel,
  eventTimeLabel,
  type PlatformEvent,
} from "@/src/components/events/platform-event";
import { buttonVariants } from "@/src/components/ui/button";
import { platformCall } from "@/src/bff/clients/platform";
import { cn } from "@/src/lib/utils";

export const metadata: Metadata = {
  title: "What’s on at RVCE",
  description: "Discover and register for events happening across RVCE.",
};

const campusMonth = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  month: "short",
});
const campusDay = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
});

function toCard(event: PlatformEvent): EventCardProps {
  return {
    title: event.title,
    club: event.clubName,
    date: eventDateRangeLabel(event.startTime, event.endTime),
    time: eventTimeLabel(event.startTime),
    venue: event.venueName,
    category: event.category,
    points: event.aicteEligible ? event.aictePoints : 0,
    price: event.isPaid ? `₹${event.feeAmount}` : "Free",
    imageUrl: event.coverImageUrl || undefined,
    href: `/events/${event.slug}`,
  };
}

async function upcomingEvents() {
  const events = await platformCall<PlatformEvent[]>("event-list");
  const now = Date.now();
  return events.filter((event) => Date.parse(event.startTime) >= now);
}

export default async function HomePage() {
  let events: PlatformEvent[] = [];
  let failed = false;
  try {
    events = await upcomingEvents();
  } catch {
    failed = true;
  }
  const [featured, ...remaining] = events;
  const featuredDate = featured ? new Date(featured.startTime) : null;

  return (
    <main className="min-h-[72vh]">
      <div className="mx-auto max-w-7xl px-4 pb-14 pt-10 sm:px-8 sm:pt-16 lg:px-12">
        <section className="grid items-center gap-8 border-b border-border pb-10 md:grid-cols-[minmax(0,1.18fr)_minmax(0,0.82fr)] md:gap-10 md:pb-16">
          <div>
            <h1 className="max-w-[13ch] font-display text-[clamp(3rem,6.75vw,6rem)] font-semibold leading-[0.96] tracking-[-0.04em]">
              What’s on at RVCE.
            </h1>
            <p className="mt-5 max-w-[38ch] text-base leading-7 text-muted-foreground sm:text-lg">
              Find workshops, talks, and meetups hosted by RVCE clubs.
            </p>
            <Link
              href="/events"
              className={cn(buttonVariants({ size: "hero" }), "mt-7 gap-3")}
            >
              Browse events <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
          {featured && featuredDate && (
            <Link
              href={`/events/${featured.slug}`}
              className="motion-confirm group block rounded-2xl bg-primary p-5 text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:p-7"
            >
              <div className="flex items-center justify-between gap-4 pb-5">
                <p className="text-sm font-medium">Next on campus</p>
                <ArrowUpRight
                  aria-hidden="true"
                  className="action-arrow size-5"
                />
              </div>
              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-4 border-t border-primary-foreground/25 pt-5 sm:gap-5">
                <time
                  dateTime={featured.startTime}
                  aria-label={eventDateRangeLabel(
                    featured.startTime,
                    featured.endTime,
                  )}
                  className="grid min-w-14 place-items-center gap-1 rounded-lg bg-[var(--marker)] px-2.5 py-2 text-[var(--marker-foreground)]"
                >
                  <span className="font-display text-3xl font-semibold leading-none tabular-nums">
                    {campusDay.format(featuredDate)}
                  </span>
                  <span className="text-xs font-medium">
                    {campusMonth.format(featuredDate)}
                  </span>
                </time>
                <div>
                  <p className="wrap-anywhere text-sm text-primary-foreground/80">
                    {featured.clubName}
                  </p>
                  <h2 className="mt-1 wrap-anywhere font-display text-2xl font-semibold leading-tight sm:text-3xl">
                    {featured.title}
                  </h2>
                  <p className="mt-3 flex items-start gap-2 text-sm leading-5 text-primary-foreground/85">
                    <MapPin
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0"
                    />
                    <span className="wrap-anywhere">
                      {featured.venueName}
                      <span className="mt-0.5 block">
                        {eventTimeLabel(featured.startTime)} IST
                      </span>
                    </span>
                  </p>
                </div>
              </div>
            </Link>
          )}
        </section>

        {(remaining.length > 0 || !featured) && (
          <section aria-labelledby="upcoming-heading" className="mt-8 sm:mt-10">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-5">
              <h2
                id="upcoming-heading"
                className="font-display text-2xl font-semibold tracking-tight sm:text-3xl"
              >
                {featured ? "More upcoming events" : "Upcoming events"}
              </h2>
              {remaining.length > 0 && (
                <Link
                  href="/events"
                  className="group inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  See all events{" "}
                  <ArrowRight
                    aria-hidden="true"
                    className="action-arrow size-4"
                  />
                </Link>
              )}
            </div>
            {failed ? (
              <p
                role="status"
                className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground"
              >
                The event listing could not load. Open the events page to try
                again.
              </p>
            ) : (
              <EventGrid
                events={remaining.slice(0, 3).map(toCard)}
                className={
                  remaining.length === 2 ? "xl:grid-cols-2" : undefined
                }
                emptyStateTitle="No upcoming events"
                emptyStateDescription="New events appear here when clubs publish them."
              />
            )}
          </section>
        )}
      </div>
    </main>
  );
}
