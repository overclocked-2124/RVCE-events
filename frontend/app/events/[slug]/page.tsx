/* eslint-disable @next/next/no-img-element -- event posters are organizer supplied media URLs. */
import type { Metadata } from "next";
import { cache } from "react";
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
import { Badge } from "@/src/components/ui/badge";
import { buttonVariants } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";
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

const getEvent = cache((slug: string) =>
  platformCall<PlatformEvent>("event-detail", { slug }),
);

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
    title: event.title,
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
      <main className="min-h-[60vh] bg-[var(--background)] px-4 py-16 text-[var(--foreground)] sm:px-8">
        <section className="mx-auto max-w-3xl border-y border-[var(--border)] py-8">
          <h1 className="font-display text-4xl">
            Event details are unavailable
          </h1>
          <p className="mt-3 text-sm leading-6 text-[var(--muted-foreground)]">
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
    <main className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-7 sm:px-8 sm:pt-10 lg:px-12">
        <Link
          href="/events"
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          All events
        </Link>
        <article className="mt-5 grid items-start gap-x-10 gap-y-7 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,24rem)] lg:grid-rows-[auto_1fr] lg:gap-y-8">
          <header className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="secondary"
                className="h-auto min-h-6 wrap-anywhere whitespace-normal rounded-md px-2.5 py-1"
              >
                {event.category}
              </Badge>
              {event.aicteEligible && (
                <Badge
                  variant="outline"
                  className="min-h-6 rounded-md border-border bg-card px-2.5 text-primary"
                >
                  <Sparkles aria-hidden="true" className="size-3.5" />
                  {event.aictePoints} AICTE activity points
                </Badge>
              )}
            </div>
            <h1 className="mt-4 max-w-[20ch] wrap-anywhere font-display text-[clamp(2.5rem,5.7vw,5rem)] font-semibold leading-[1.02] tracking-[-0.04em]">
              {event.title}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground sm:text-base">
              Hosted by{" "}
              {event.clubSlug ? (
                <Link
                  className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
                  href={`/clubs/${event.clubSlug}`}
                >
                  {event.clubName}
                </Link>
              ) : (
                event.clubName
              )}
            </p>
          </header>

          <aside
            aria-label="Event information"
            className="min-w-0 self-start rounded-2xl border border-border bg-card p-4 sm:p-6 lg:sticky lg:top-6 lg:col-start-2 lg:row-start-1 lg:row-span-2"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[var(--muted-foreground)]">Entry</p>
                <p className="mt-1 font-[var(--font-space-grotesk)] text-2xl font-semibold tabular-nums">
                  {event.isPaid ? `₹${event.feeAmount}` : "Free"}
                </p>
              </div>
              <span className="inline-flex items-center gap-2 text-right text-xs text-[var(--muted-foreground)]">
                <span
                  aria-hidden="true"
                  className={`size-2 rounded-full ${open ? "bg-[var(--feedback-success)]" : "bg-[var(--feedback-warning)]"}`}
                />
                {openText}
              </span>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4 border-y border-border py-4 text-sm sm:gap-5">
              <div className="flex gap-3">
                <CalendarDays
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-[var(--muted-foreground)]"
                />
                <div>
                  <dt className="text-xs text-[var(--muted-foreground)]">
                    Date
                  </dt>
                  <dd className="mt-1 wrap-anywhere">{eventDates}</dd>
                </div>
              </div>
              <div className="flex gap-3">
                <Clock3
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-[var(--muted-foreground)]"
                />
                <div>
                  <dt className="text-xs text-[var(--muted-foreground)]">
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
                  className="mt-0.5 size-4 shrink-0 text-[var(--muted-foreground)]"
                />
                <div>
                  <dt className="text-xs text-[var(--muted-foreground)]">
                    Where
                  </dt>
                  <dd className="mt-1 wrap-anywhere">{event.venueName}</dd>
                </div>
              </div>
              <div className="flex gap-3">
                <Users
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-[var(--muted-foreground)]"
                />
                <div>
                  <dt className="text-xs text-[var(--muted-foreground)]">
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
            {open && (
              <Link
                href={`/events/${event.slug}/register`}
                className={cn(
                  buttonVariants({ size: "hero" }),
                  "mt-5 w-full px-4 text-sm",
                )}
              >
                {seatsLeft === 0
                  ? "Join the waitlist"
                  : "Register for this event"}{" "}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            )}
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <a
                href={`/events/${event.slug}/calendar`}
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "min-h-11 px-3",
                )}
              >
                Add to calendar (.ics)
              </a>
              <EventShareButton title={event.title} />
            </div>
            {open && event.registrationDeadline && (
              <p className="mt-4 text-xs leading-5 text-[var(--muted-foreground)]">
                Registration closes{" "}
                {eventDateLabel(event.registrationDeadline, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}{" "}
                IST.
              </p>
            )}
          </aside>

          <div className="min-w-0 lg:col-start-1">
            {event.coverImageUrl && (
              <div className="mb-6 overflow-hidden rounded-2xl border border-border bg-card">
                <img
                  src={event.coverImageUrl}
                  alt={`Poster for ${event.title}`}
                  width={960}
                  height={540}
                  className="aspect-video h-auto w-full object-cover"
                />
              </div>
            )}
            <section
              aria-labelledby="about-event"
              className="border-t border-border pb-7 pt-6"
            >
              <h2
                id="about-event"
                className="font-display text-2xl font-semibold tracking-tight sm:text-3xl"
              >
                About this event
              </h2>
              <p className="mt-4 max-w-3xl whitespace-pre-line text-sm leading-7 text-[var(--muted-foreground)] sm:text-base">
                {event.description}
              </p>
            </section>
            {event.agenda && <EventAgenda sessions={event.agenda} />}
            {event.tags.length > 0 && (
              <ul
                aria-label="Event topics"
                className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-5"
              >
                {event.tags.map((tag) => (
                  <li
                    key={tag}
                    className="border border-[var(--border)] px-3 py-1.5 font-[var(--font-space-grotesk)] text-xs"
                  >
                    {tag}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </article>
        <footer className="mt-12 border-t border-[var(--border)] pt-5 text-xs text-[var(--muted-foreground)]">
          Event details are provided by {event.clubName}. Times shown in India
          Standard Time.
        </footer>
      </div>
    </main>
  );
}
