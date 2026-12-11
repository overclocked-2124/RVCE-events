import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Globe2 } from "lucide-react";
import { EventGrid } from "@/src/components/events/event-grid";
import type { EventCardProps } from "@/src/components/events/event-card";
import { eventDateRangeLabel, eventTimeLabel } from "@/src/components/events/platform-event";
import type { PublicClub, PublicClubDetail, PublicClubEvent } from "./club-public-types";

function toEventCard(event: PublicClubEvent, clubName: string): EventCardProps {
  return {
    title: event.title,
    club: clubName,
    date: eventDateRangeLabel(event.startTime, event.endTime),
    time: eventTimeLabel(event.startTime),
    venue: event.venueName,
    category: event.category,
    points: event.aicteEligible ? event.aictePoints : 0,
    price: event.isPaid ? `₹${event.feeAmount}` : "Free",
    imageUrl: event.coverImageUrl || undefined,
    imageAlt: `${event.title} poster`,
    status: event.registeredCount >= event.capacity ? "sold-out" : "available",
    href: `/events/${event.slug}`,
  };
}

function eventSort(a: PublicClubEvent, b: PublicClubEvent) {
  return Date.parse(a.startTime) - Date.parse(b.startTime);
}

/** Public club page with the event-date hierarchy used across the noticeboard. */
export function ClubMicrosite({ club }: { club: PublicClubDetail }) {
  const upcoming = club.events.filter((event) => event.upcoming).toSorted(eventSort);
  const past = club.events.filter((event) => !event.upcoming).toSorted((a, b) => eventSort(b, a));

  return (
    <main className="min-h-screen bg-[var(--bg-cobalt)] text-[var(--text-blush)]">
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-8 sm:pt-12 lg:px-12">
        <Link href="/clubs" className="inline-flex min-h-10 items-center gap-2 text-sm text-[var(--text-blush-muted)] underline-offset-4 hover:text-[var(--text-blush)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-blush-strong)]">
          <ArrowLeft aria-hidden="true" className="size-4" />
          All clubs
        </Link>
        <header className="mt-7 grid gap-6 border-y border-[var(--border-blush)] py-8 md:grid-cols-[minmax(0,1fr)_minmax(16rem,26rem)] md:items-end md:py-10">
          <div>
            <h1 className="max-w-4xl break-words font-aalto text-6xl leading-[0.9] sm:text-7xl lg:text-8xl">{club.name}</h1>
            {club.shortDescription && (
              <p className="mt-5 max-w-2xl whitespace-pre-line text-sm leading-7 text-[var(--text-blush-muted)] sm:text-base">{club.shortDescription}</p>
            )}
          </div>
          {club.websiteUrl && (
            <a
              href={club.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 justify-self-start border-b border-[var(--border-blush-strong)] text-sm hover:bg-[var(--text-blush)] hover:px-3 hover:text-[var(--bg-cobalt)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-blush-strong)] md:justify-self-end"
            >
              <Globe2 aria-hidden="true" className="size-4" />
              Club website
              <ArrowUpRight aria-hidden="true" className="size-4" />
            </a>
          )}
        </header>

        <div className="mt-10 space-y-14">
          <section aria-labelledby="upcoming-events">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border-blush)] pb-3">
              <h2 id="upcoming-events" className="font-aalto text-4xl sm:text-5xl">Upcoming events</h2>
              <span className="text-sm text-[var(--text-blush-muted)]">{upcoming.length} {upcoming.length === 1 ? "event" : "events"}</span>
            </div>
            <EventGrid
              events={upcoming.map((event) => toEventCard(event, club.name))}
              emptyStateTitle="No upcoming events"
              emptyStateDescription="Check back here when the club publishes its next event."
            />
          </section>

          {past.length > 0 && (
            <section aria-labelledby="past-events">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border-blush)] pb-3">
                <h2 id="past-events" className="font-aalto text-4xl sm:text-5xl">Past events</h2>
                <span className="text-sm text-[var(--text-blush-muted)]">Event details remain available</span>
              </div>
              <EventGrid events={past.map((event) => toEventCard(event, club.name))} />
            </section>
          )}
        </div>
        <footer className="mt-14 border-t border-[var(--border-blush)] pt-5 text-sm text-[var(--text-blush-muted)]">
          <Link className="underline underline-offset-4 hover:text-[var(--text-blush)]" href="/club/portal">Club management portal</Link>
        </footer>
      </div>
    </main>
  );
}

/** Lightweight directory of active clubs with public pages. */
export function ClubDirectory({ clubs }: { clubs: PublicClub[] }) {
  return (
    <main className="min-h-screen bg-[var(--bg-cobalt)] text-[var(--text-blush)]">
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-8 sm:pt-12 lg:px-12">
        <Link href="/events" className="inline-flex min-h-10 items-center gap-2 text-sm text-[var(--text-blush-muted)] underline-offset-4 hover:text-[var(--text-blush)] hover:underline">
          <ArrowLeft aria-hidden="true" className="size-4" />
          Campus events
        </Link>
        <header className="mt-7 grid gap-6 border-b border-[var(--border-blush)] pb-8 md:grid-cols-[minmax(0,1fr)_minmax(16rem,24rem)] md:items-end">
          <h1 className="max-w-4xl font-aalto text-6xl leading-[0.9] sm:text-7xl lg:text-8xl">Campus clubs</h1>
          <p className="max-w-md text-sm leading-6 text-[var(--text-blush-muted)] md:justify-self-end">Explore the student groups behind RVCE events and see what they have coming up.</p>
        </header>
        {clubs.length === 0 ? (
          <div className="mt-8 border-y border-[var(--border-blush)] py-12">
            <h2 className="font-aalto text-3xl">Club pages are on their way</h2>
            <p className="mt-3 text-sm leading-6 text-[var(--text-blush-muted)]">Active clubs will appear here as they publish their public profiles.</p>
          </div>
        ) : (
          <ul className="mt-8 divide-y divide-[var(--border-blush)] border-y border-[var(--border-blush)]">
            {clubs.map((club) => (
              <li key={club.slug}>
                <Link href={`/clubs/${club.slug}`} className="group grid gap-3 py-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-blush-strong)] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8">
                  <span>
                    <span className="block font-aalto text-3xl leading-tight group-hover:underline group-hover:underline-offset-4 sm:text-4xl">{club.name}</span>
                    {club.shortDescription && <span className="mt-2 block max-w-3xl text-sm leading-6 text-[var(--text-blush-muted)]">{club.shortDescription}</span>}
                  </span>
                  <span aria-hidden="true" className="inline-flex min-h-10 items-center gap-2 text-sm text-[var(--text-blush-muted)] group-hover:text-[var(--text-blush)]">View club <ArrowUpRight className="size-4" /></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
