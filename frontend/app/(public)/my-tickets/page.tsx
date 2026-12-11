import Link from "next/link";
import { ArrowRight, Ticket } from "lucide-react";
import { getSession } from "@/src/bff/auth";
import { platformCall } from "@/src/bff/clients/platform";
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
      <main className="min-h-[70vh] bg-[var(--bg-cobalt)] text-[var(--text-blush)]">
        <section className="mx-auto max-w-4xl px-4 py-16 sm:px-8 lg:px-12">
          <p className="font-[var(--font-space-grotesk)] text-sm text-[var(--text-blush-muted)]">
            Your registrations
          </p>
          <h1 className="mt-3 font-aalto text-6xl leading-[0.9] sm:text-7xl">
            My tickets
          </h1>
          <p className="mt-5 max-w-lg text-sm leading-6 text-[var(--text-blush-muted)]">
            Sign in with your RVCE account to see your registrations, entrance
            passes and payment updates.
          </p>
          <a
            href={`/api/auth/login?returnTo=${encodeURIComponent("/my-tickets")}`}
            className="mt-6 inline-flex min-h-12 items-center gap-2 bg-[var(--text-blush)] px-5 font-medium text-[var(--bg-cobalt)]"
          >
            Sign in with RVCE{" "}
            <ArrowRight aria-hidden="true" className="size-4" />
          </a>
        </section>
      </main>
    );

  let tickets: PlatformTicket[] = [];
  let failed = false;
  try {
    tickets = await platformCall<PlatformTicket[]>("ticket-list");
  } catch {
    failed = true;
  }

  const active = tickets.filter((ticket) => ticket.status !== "CANCELLED");
  const past = tickets.filter((ticket) => ticket.status === "CANCELLED");
  const newestFirst = (a: PlatformTicket, b: PlatformTicket) =>
    Date.parse(a.startTime) - Date.parse(b.startTime);

  return (
    <main className="min-h-[70vh] bg-[var(--bg-cobalt)] text-[var(--text-blush)]">
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-8 sm:pt-12 lg:px-12">
        <p className="font-[var(--font-space-grotesk)] text-sm text-[var(--text-blush-muted)]">
          {session.name} · {session.email}
        </p>
        <h1 className="mt-3 font-aalto text-6xl leading-[0.9] sm:text-7xl">
          My tickets
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-6 text-[var(--text-blush-muted)]">
          Your event passes and registration updates live here. Keep the QR code
          ready when you arrive.
        </p>
        {failed ? (
          <section
            role="alert"
            className="mt-8 border-y border-[var(--border-blush)] py-8"
          >
            <h2 className="font-aalto text-3xl">Tickets could not load</h2>
            <p className="mt-2 text-sm text-[var(--text-blush-muted)]">
              Refresh this page to check again.
            </p>
          </section>
        ) : tickets.length === 0 ? (
          <section className="mt-8 border-y border-[var(--border-blush)] py-10">
            <Ticket
              aria-hidden="true"
              className="size-6 text-[var(--text-blush-muted)]"
            />
            <h2 className="mt-4 font-aalto text-3xl">No tickets yet</h2>
            <p className="mt-2 max-w-lg text-sm leading-6 text-[var(--text-blush-muted)]">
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
            {active.length > 0 && (
              <section aria-labelledby="registrations">
                <div className="mb-4 flex items-end justify-between gap-3 border-b border-[var(--border-blush)] pb-3">
                  <h2
                    id="registrations"
                    className="font-aalto text-3xl sm:text-4xl"
                  >
                    Registrations
                  </h2>
                  <span className="text-xs text-[var(--text-blush-muted)]">
                    {active.length} {active.length === 1 ? "ticket" : "tickets"}
                  </span>
                </div>
                <div className="space-y-4">
                  {active.toSorted(newestFirst).map((ticket) => (
                    <TicketCard key={ticket.id} ticket={ticket} />
                  ))}
                </div>
              </section>
            )}
            {past.length > 0 && (
              <section aria-labelledby="cancelled-tickets">
                <div className="mb-4 flex items-end justify-between gap-3 border-b border-[var(--border-blush)] pb-3">
                  <h2
                    id="cancelled-tickets"
                    className="font-aalto text-3xl sm:text-4xl"
                  >
                    Cancelled
                  </h2>
                  <span className="text-xs text-[var(--text-blush-muted)]">
                    {past.length} {past.length === 1 ? "ticket" : "tickets"}
                  </span>
                </div>
                <div className="space-y-4">
                  {past.toSorted(newestFirst).map((ticket) => (
                    <TicketCard key={ticket.id} ticket={ticket} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
