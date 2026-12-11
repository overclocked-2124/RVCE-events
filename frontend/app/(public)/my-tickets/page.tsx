import Link from "next/link";
import { ArrowRight, RotateCw, Ticket } from "lucide-react";
import { getSession } from "@/src/bff/auth";
import { platformCall } from "@/src/bff/clients/platform";
import { buttonVariants } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";
import { TicketCard } from "@/src/components/tickets/ticket-card";
import type { PlatformTicket } from "@/src/components/events/platform-event";

export const metadata = {
  title: "My tickets — RVCE Events",
  description: "View your RVCE event registrations and tickets.",
};

export default async function MyTicketsPage() {
  const session = await getSession();
  if (!session)
    return (
      <main className="min-h-[70vh] bg-[var(--background)] text-[var(--foreground)]">
        <section className="mx-auto max-w-4xl px-4 py-16 sm:px-8 lg:px-12">
          <p className="font-[var(--font-space-grotesk)] text-sm text-[var(--muted-foreground)]">
            Your registrations
          </p>
          <h1 className="mt-3 font-display text-6xl leading-[0.9] sm:text-7xl">
            My tickets
          </h1>
          <p className="mt-5 max-w-lg text-sm leading-6 text-[var(--muted-foreground)]">
            Sign in with your RVCE account to see your registrations, entrance
            passes and payment updates.
          </p>
          <a
            href={`/api/auth/login?returnTo=${encodeURIComponent("/my-tickets")}`}
            className="mt-6 inline-flex min-h-12 items-center gap-2 bg-primary px-5 font-medium text-primary-foreground"
          >
            Sign in with RVCE{" "}
            <ArrowRight aria-hidden="true" className="size-4" />
          </a>
        </section>
      </main>
    );

  if (session.role !== "student")
    return (
      <main className="mx-auto min-h-[70vh] w-full max-w-4xl px-4 py-16 sm:px-8 lg:px-12">
        <h1 className="font-display text-5xl font-semibold tracking-tight">
          My tickets
        </h1>
        <p className="mt-4 max-w-lg text-muted-foreground">
          Sign in with a student account to view your event tickets.
        </p>
        <form action="/api/auth/logout" method="post">
          <button
            type="submit"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "mt-5 min-h-11",
            )}
          >
            Sign out
          </button>
        </form>
      </main>
    );

  let tickets: PlatformTicket[] = [];
  let failed = false;
  try {
    tickets = await platformCall<PlatformTicket[]>("ticket-list");
  } catch {
    failed = true;
  }

  const now = Date.now();
  const byStart = (a: PlatformTicket, b: PlatformTicket) =>
    Date.parse(a.startTime) - Date.parse(b.startTime);
  const active = tickets.filter((ticket) => ticket.status !== "CANCELLED");
  const sections = [
    {
      id: "upcoming",
      title: "Upcoming events",
      tickets: active
        .filter((ticket) => Date.parse(ticket.endTime) > now)
        .toSorted(byStart),
    },
    {
      id: "past-events",
      title: "Past events",
      tickets: active
        .filter((ticket) => Date.parse(ticket.endTime) <= now)
        .toSorted((a, b) => byStart(b, a)),
    },
    {
      id: "cancelled",
      title: "Cancelled registrations",
      tickets: tickets
        .filter((ticket) => ticket.status === "CANCELLED")
        .toSorted((a, b) => byStart(b, a)),
    },
  ];

  return (
    <main className="min-h-[70vh] bg-[var(--background)] text-[var(--foreground)]">
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-8 sm:pt-12 lg:px-12">
        <h1 className="font-display text-5xl font-semibold leading-none tracking-tight sm:text-6xl">
          My tickets
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-6 text-[var(--muted-foreground)]">
          Show the ticket QR at the entrance, or save a copy to use offline.
        </p>
        {failed ? (
          <section
            role="alert"
            className="mt-8 border-y border-[var(--border)] py-8"
          >
            <h2 className="font-display text-3xl">Tickets could not load</h2>
            <form action="/my-tickets" method="get">
              <button
                type="submit"
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "mt-4 min-h-11 gap-2",
                )}
              >
                <RotateCw aria-hidden="true" /> Try again
              </button>
            </form>
          </section>
        ) : tickets.length === 0 ? (
          <section className="mt-8 border-y border-[var(--border)] py-10">
            <Ticket
              aria-hidden="true"
              className="size-6 text-[var(--muted-foreground)]"
            />
            <h2 className="mt-4 font-display text-3xl">No tickets yet</h2>
            <p className="mt-2 max-w-lg text-sm leading-6 text-[var(--muted-foreground)]">
              Once you register for an event, the ticket and its entrance QR
              will appear here.
            </p>
            <Link
              href="/events"
              className="mt-5 inline-flex min-h-10 items-center gap-2 underline underline-offset-4"
            >
              Explore campus events{" "}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </section>
        ) : (
          <div className="mt-8 space-y-12">
            {sections.map(
              ({ id, title, tickets }) =>
                tickets.length > 0 && (
                  <section key={id} aria-labelledby={id}>
                    <div className="mb-4 flex items-end justify-between gap-3 border-b border-border pb-3">
                      <h2
                        id={id}
                        className="font-display text-2xl font-semibold tracking-tight sm:text-3xl"
                      >
                        {title}
                      </h2>
                      <span className="shrink-0 text-sm text-muted-foreground">
                        {tickets.length}{" "}
                        {tickets.length === 1 ? "ticket" : "tickets"}
                      </span>
                    </div>
                    <div className="space-y-4">
                      {tickets.map((ticket) => (
                        <TicketCard
                          key={ticket.id}
                          ticket={ticket}
                          eventEnded={Date.parse(ticket.endTime) <= now}
                        />
                      ))}
                    </div>
                  </section>
                ),
            )}
          </div>
        )}
      </div>
    </main>
  );
}
