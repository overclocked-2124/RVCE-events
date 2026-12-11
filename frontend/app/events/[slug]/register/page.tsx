import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, MapPin } from "lucide-react";
import { getSession } from "@/src/bff/auth";
import { RegistrationForm } from "@/src/components/events/registration-form";
import {
  eventDateLabel,
  eventIsRegistrationOpen,
  type PlatformEvent,
} from "@/src/components/events/platform-event";
import { platformCall } from "@/src/bff/clients/platform";
import { PlatformApiError } from "@/src/lib/platform-api";

export default async function RegisterPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let event: PlatformEvent;
  try {
    event = await platformCall<PlatformEvent>("event-detail", { slug });
  } catch (error) {
    if (error instanceof PlatformApiError && error.status === 404) notFound();
    return (
      <main className="min-h-[60vh] bg-[var(--bg-cobalt)] px-4 py-16 text-[var(--text-blush)] sm:px-8">
        <section className="mx-auto max-w-3xl border-y border-[var(--border-blush)] py-8">
          <h1 className="font-aalto text-4xl">Registration is unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-[var(--text-blush-muted)]">
            We could not load this event right now. Return to the event page and
            try again shortly.
          </p>
          <Link
            href="/events"
            className="mt-5 inline-flex min-h-10 items-center gap-2 underline underline-offset-4"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Browse events
          </Link>
        </section>
      </main>
    );
  }
  const session = await getSession();
  const open = eventIsRegistrationOpen(event);

  return (
    <main className="min-h-screen bg-[var(--bg-cobalt)] text-[var(--text-blush)]">
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-7 sm:px-8 sm:pt-10 lg:px-12">
        <Link
          href={`/events/${event.slug}`}
          className="inline-flex min-h-10 items-center gap-2 text-sm text-[var(--text-blush-muted)] hover:text-[var(--text-blush)]"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to event
        </Link>
        <div className="mt-7 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-14">
          <section>
            <p className="font-[var(--font-space-grotesk)] text-sm text-[var(--text-blush-muted)]">
              {event.clubName}
            </p>
            <h1 className="mt-3 font-aalto text-5xl leading-[0.9] sm:text-6xl">
              Register for {event.title}
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-[var(--text-blush-muted)]">
              {open
                ? event.registeredCount >= event.capacity
                  ? "Complete the form to join the waitlist. We’ll let you know if a place opens."
                  : "Complete the form to reserve your place. Your ticket will appear in My tickets after you register."
                : "Registration is closed for this event."}
            </p>
            <div className="mt-7">
              {open ? (
                <RegistrationForm event={event} session={session} />
              ) : (
                <p className="border-y border-[var(--border-blush)] py-5 text-sm">
                  This event is no longer accepting registrations.
                </p>
              )}
            </div>
          </section>
          <aside className="self-start border-y border-[var(--border-blush)] py-5 lg:sticky lg:top-6 lg:border lg:p-5">
            <p className="text-xs text-[var(--text-blush-muted)]">Your event</p>
            <h2 className="mt-2 font-aalto text-3xl">{event.title}</h2>
            <dl className="mt-5 space-y-4 border-y border-[var(--border-blush)] py-5 text-sm">
              <div className="flex gap-3">
                <CalendarDays
                  aria-hidden="true"
                  className="size-4 shrink-0 text-[var(--text-blush-muted)]"
                />
                <div>
                  <dt className="text-xs text-[var(--text-blush-muted)]">
                    Date
                  </dt>
                  <dd className="mt-1">{eventDateLabel(event.startTime)}</dd>
                </div>
              </div>
              <div className="flex gap-3">
                <MapPin
                  aria-hidden="true"
                  className="size-4 shrink-0 text-[var(--text-blush-muted)]"
                />
                <div>
                  <dt className="text-xs text-[var(--text-blush-muted)]">
                    Venue
                  </dt>
                  <dd className="mt-1">{event.venueName}</dd>
                </div>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[var(--text-blush-muted)]">Entry</dt>
                <dd>{event.isPaid ? `₹${event.feeAmount}` : "Free"}</dd>
              </div>
            </dl>
            {event.isPaid && (
              <p className="mt-4 text-xs leading-5 text-[var(--text-blush-muted)]">
                A payment screenshot is required. The club will verify your
                payment before confirming your ticket.
              </p>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
