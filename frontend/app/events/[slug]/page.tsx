/* eslint-disable @next/next/no-img-element -- event posters are organizer supplied media URLs. */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock3,
  MapPin,
  Sparkles,
  Users,
} from "lucide-react";
import { EventShareButton } from "@/src/components/events/event-share-button";
import { EventAgenda } from "@/src/components/events/event-agenda";
import {
  eventDateLabel,
  eventDateRangeLabel,
  eventIsRegistrationOpen,
  eventTimeLabel,
  type PlatformEvent,
} from "@/src/components/events/platform-event";
import { platformCall } from "@/src/bff/clients/platform";
import { PlatformApiError } from "@/src/lib/platform-api";

type Props = { params: Promise<{ slug: string }> };

async function getEvent(slug: string) {
  return platformCall<PlatformEvent>("event-detail", { slug });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  let event: PlatformEvent;
  try {
    event = await getEvent(slug);
  } catch {
    return { title: "RVCE Events" };
  }
  const description = event.description.slice(0, 160);
  return {
    title: `${event.title} — RVCE Events`,
    description,
    openGraph: {
      type: "article",
      title: event.title,
      description,
      url: `/events/${event.slug}`,
      images: [
        { url: `/events/${event.slug}/opengraph-image`, alt: event.title },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: event.title,
      description,
      images: [`/events/${event.slug}/opengraph-image`],
    },
  };
}

export default async function EventPage({ params }: Props) {
  const { slug } = await params;
  let event: PlatformEvent;
  try {
    event = await getEvent(slug);
  } catch (error) {
    if (error instanceof PlatformApiError && error.status === 404) notFound();
    return (
      <main className="min-h-[60vh] bg-[var(--bg-cobalt)] px-4 py-16 text-[var(--text-blush)] sm:px-8">
        <section className="mx-auto max-w-3xl border-y border-[var(--border-blush)] py-8">
          <h1 className="font-aalto text-4xl">Event details are unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-[var(--text-blush-muted)]">
            We could not load this event just now. Try again in a little while.
          </p>
          <Link
            href="/events"
            className="mt-5 inline-flex min-h-10 items-center gap-2 underline underline-offset-4"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back to events
          </Link>
        </section>
      </main>
    );
  }

  const seatsLeft = Math.max(0, event.capacity - event.registeredCount);
  const open = eventIsRegistrationOpen(event);
  const isCancelled = event.status === "CANCELLED";
  const eventDates = eventDateRangeLabel(event.startTime, event.endTime);
  const openText = isCancelled
    ? "Event cancelled"
    : open
      ? "Registration open"
      : seatsLeft === 0
        ? "Fully booked"
        : "Registration closed";

  return (
    <main className="min-h-screen bg-[var(--bg-cobalt)] text-[var(--text-blush)]">
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-7 sm:px-8 sm:pt-10 lg:px-12">
        <Link
          href="/events"
          className="inline-flex min-h-10 items-center gap-2 text-sm text-[var(--text-blush-muted)] hover:text-[var(--text-blush)]"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          All events
        </Link>
        <article className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.55fr)] lg:gap-12">
          <div>
            <div className="relative aspect-[16/9] overflow-hidden border border-[var(--border-blush)] bg-[var(--surface-dark)]">
              {event.coverImageUrl ? (
                <img
                  src={event.coverImageUrl}
                  alt={`${event.title} event poster`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="grid h-full content-center gap-3 bg-[var(--surface-dark-raised)] p-5 pb-14 sm:p-8 sm:pb-14">
                  <p className="font-aalto text-4xl leading-none sm:text-6xl">
                    {eventDates}
                  </p>
                  <p className="max-w-xl text-sm text-[var(--text-blush-muted)]">
                    {eventTimeLabel(event.startTime)} · {event.venueName}
                  </p>
                </div>
              )}
              <p className="absolute bottom-3 left-3 border border-[var(--border-blush-strong)] bg-[var(--bg-cobalt)] px-3 py-2 font-[var(--font-space-grotesk)] text-sm">
                {event.category}
              </p>
            </div>
            <header className="mt-7 border-b border-[var(--border-blush)] pb-7">
              <p className="font-[var(--font-space-grotesk)] text-sm text-[var(--text-blush-muted)]">
                Hosted by{" "}
                {event.clubSlug ? (
                  <Link
                    className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4"
                    href={`/clubs/${event.clubSlug}`}
                  >
                    {event.clubName}
                  </Link>
                ) : (
                  event.clubName
                )}
              </p>
              <h1 className="mt-3 max-w-4xl font-aalto text-6xl leading-[0.88] sm:text-7xl lg:text-8xl">
                {event.title}
              </h1>
              {event.aicteEligible && (
                <p className="mt-5 inline-flex items-center gap-2 text-sm">
                  <Sparkles aria-hidden="true" className="size-4" />
                  {event.aictePoints} AICTE activity points
                </p>
              )}
            </header>
            <section aria-labelledby="about-event" className="py-7">
              <h2 id="about-event" className="font-aalto text-3xl sm:text-4xl">
                About this event
              </h2>
              <p className="mt-4 max-w-3xl whitespace-pre-line text-sm leading-7 text-[var(--text-blush-muted)] sm:text-base">
                {event.description}
              </p>
            </section>
            {event.agenda && <EventAgenda sessions={event.agenda} />}
            {event.tags.length > 0 && (
              <ul
                aria-label="Event topics"
                className="flex flex-wrap gap-2 border-t border-[var(--border-blush)] pt-5"
              >
                {event.tags.map((tag) => (
                  <li
                    key={tag}
                    className="border border-[var(--border-blush)] px-3 py-1.5 font-[var(--font-space-grotesk)] text-xs"
                  >
                    {tag}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <aside
            aria-label="Event information"
            className="self-start border-y border-[var(--border-blush)] py-5 lg:sticky lg:top-6 lg:border lg:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[var(--text-blush-muted)]">Entry</p>
                <p className="mt-1 font-[var(--font-space-grotesk)] text-2xl font-semibold tabular-nums">
                  {event.isPaid ? `₹${event.feeAmount}` : "Free"}
                </p>
              </div>
              <span className="inline-flex items-center gap-2 text-right text-xs text-[var(--text-blush-muted)]">
                <span
                  aria-hidden="true"
                  className={`size-2 rounded-full ${open ? "bg-[var(--feedback-success)]" : "bg-[var(--feedback-warning)]"}`}
                />
                {openText}
              </span>
            </div>
            <dl className="mt-6 space-y-5 border-y border-[var(--border-blush)] py-5 text-sm">
              <div className="flex gap-3">
                <CalendarDays
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-[var(--text-blush-muted)]"
                />
                <div>
                  <dt className="text-xs text-[var(--text-blush-muted)]">
                    Date
                  </dt>
                  <dd className="mt-1">{eventDates}</dd>
                </div>
              </div>
              <div className="flex gap-3">
                <Clock3
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-[var(--text-blush-muted)]"
                />
                <div>
                  <dt className="text-xs text-[var(--text-blush-muted)]">
                    Time
                  </dt>
                  <dd className="mt-1">
                    {eventTimeLabel(event.startTime)} –{" "}
                    {eventTimeLabel(event.endTime)} IST
                  </dd>
                </div>
              </div>
              <div className="flex gap-3">
                <MapPin
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-[var(--text-blush-muted)]"
                />
                <div>
                  <dt className="text-xs text-[var(--text-blush-muted)]">
                    Where
                  </dt>
                  <dd className="mt-1">{event.venueName}</dd>
                </div>
              </div>
              <div className="flex gap-3">
                <Users
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-[var(--text-blush-muted)]"
                />
                <div>
                  <dt className="text-xs text-[var(--text-blush-muted)]">
                    Places
                  </dt>
                  <dd className="mt-1">
                    {seatsLeft > 0
                      ? `${seatsLeft} of ${event.capacity} remaining`
                      : `Waitlist ${event.waitlistEnabled ? "available" : "not available"}`}
                  </dd>
                </div>
              </div>
            </dl>
            {open ? (
              <Link
                href={`/events/${event.slug}/register`}
                className="mt-5 flex min-h-12 items-center justify-center gap-2 bg-[var(--text-blush)] px-4 text-sm font-semibold text-[var(--bg-cobalt)] hover:bg-[var(--text-blush-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-blush-strong)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-cobalt)]"
              >
                {seatsLeft === 0
                  ? "Join the waitlist"
                  : "Register for this event"}{" "}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            ) : (
              <p className="mt-5 border border-[var(--border-blush)] px-4 py-3 text-center text-sm text-[var(--text-blush-muted)]">
                {openText}
              </p>
            )}
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <a
                href={`/events/${event.slug}/calendar`}
                className="inline-flex min-h-11 items-center justify-center border border-[var(--border-blush)] px-3 text-sm hover:border-[var(--border-blush-strong)]"
              >
                Add to calendar (.ics)
              </a>
              <EventShareButton title={event.title} />
            </div>
            {event.registrationDeadline && (
              <p className="mt-4 text-xs leading-5 text-[var(--text-blush-muted)]">
                Registration closes{" "}
                {eventDateLabel(event.registrationDeadline, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}{" "}
                IST.
              </p>
            )}
          </aside>
        </article>
        <footer className="mt-12 border-t border-[var(--border-blush)] pt-5 text-xs text-[var(--text-blush-muted)]">
          Event details are provided by {event.clubName}. Times shown in India
          Standard Time.
        </footer>
      </div>
    </main>
  );
}
