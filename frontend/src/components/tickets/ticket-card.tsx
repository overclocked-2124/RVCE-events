/* eslint-disable @next/next/no-img-element -- ticket QR is generated as a local data URL for offline saving. */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  MapPin,
  TicketX,
} from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { platformFetch } from "@/src/lib/platform-api";
import type { PlatformTicket } from "@/src/components/events/platform-event";

const ticketStatus: Record<PlatformTicket["status"], string> = {
  CONFIRMED: "Confirmed",
  WAITLISTED: "Waitlisted",
  CANCELLED: "Cancelled",
};
const paymentStatus: Record<PlatformTicket["paymentStatus"], string> = {
  FREE: "No payment required",
  PENDING_VERIFICATION: "Payment under review",
  VERIFIED: "Payment verified",
  REJECTED: "Payment needs attention",
};

function localDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
  }).format(new Date(value));
}
function localTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function TicketCard({
  ticket: initialTicket,
}: {
  ticket: PlatformTicket;
}) {
  const [ticket, setTicket] = useState(initialTicket);
  const [qr, setQr] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [error, setError] = useState("");
  const canCancel = ticket.status !== "CANCELLED" && !ticket.checkedInAt;
  const canDisplayQr = Boolean(
    ticket.ticketCode &&
    ticket.status === "CONFIRMED" &&
    (ticket.paymentStatus === "FREE" || ticket.paymentStatus === "VERIFIED"),
  );

  useEffect(() => {
    let active = true;
    if (canDisplayQr && ticket.ticketCode) {
      QRCode.toDataURL(ticket.ticketCode, {
        errorCorrectionLevel: "H",
        margin: 2,
        width: 280,
      })
        .then((url) => {
          if (active) setQr(url);
        })
        .catch(() => {
          if (active)
            setError(
              "Ticket code could not be displayed. Open your email for another copy.",
            );
        });
    }
    return () => {
      active = false;
    };
  }, [canDisplayQr, ticket.ticketCode]);

  useEffect(() => {
    const updateNow = () => setNow(Date.now());
    updateNow();
    const interval = window.setInterval(updateNow, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  async function cancelTicket() {
    setBusy(true);
    setError("");
    try {
      const updated = await platformFetch<PlatformTicket>("ticket-cancel", {
        id: ticket.id,
      });
      setTicket(updated);
      setConfirmCancel(false);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "This ticket could not be cancelled. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="grid gap-5 border border-[var(--border-blush)] bg-[var(--surface-dark)] p-4 sm:p-6 md:grid-cols-[minmax(0,1fr)_14rem]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-[var(--font-space-grotesk)] text-xs text-[var(--text-blush-muted)]">
              {ticketStatus[ticket.status]}
            </p>
            <h2 className="mt-2 font-aalto text-3xl leading-none sm:text-4xl">
              <Link
                href={`/events/${ticket.eventSlug}`}
                className="underline decoration-transparent underline-offset-4 hover:decoration-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-blush-strong)]"
              >
                {ticket.eventTitle}
              </Link>
            </h2>
          </div>
          {ticket.checkedInAt && (
            <span className="inline-flex items-center gap-1.5 border border-[var(--feedback-success)]/50 px-2.5 py-1.5 text-xs text-[var(--feedback-success)]">
              <CheckCircle2 aria-hidden="true" className="size-3.5" />
              Attended
            </span>
          )}
        </div>
        <dl className="mt-5 grid gap-x-5 gap-y-4 border-y border-[var(--border-blush)] py-4 text-sm sm:grid-cols-2">
          <div className="flex gap-3">
            <CalendarDays
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-[var(--text-blush-muted)]"
            />
            <div>
              <dt className="text-xs text-[var(--text-blush-muted)]">Date</dt>
              <dd className="mt-1">{localDate(ticket.startTime)}</dd>
            </div>
          </div>
          <div className="flex gap-3">
            <Clock3
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-[var(--text-blush-muted)]"
            />
            <div>
              <dt className="text-xs text-[var(--text-blush-muted)]">Time</dt>
              <dd className="mt-1">
                {localTime(ticket.startTime)} – {localTime(ticket.endTime)} IST
              </dd>
            </div>
          </div>
          <div className="flex gap-3 sm:col-span-2">
            <MapPin
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-[var(--text-blush-muted)]"
            />
            <div>
              <dt className="text-xs text-[var(--text-blush-muted)]">Venue</dt>
              <dd className="mt-1">{ticket.venueName}</dd>
            </div>
          </div>
        </dl>
        <p className="mt-4 text-xs text-[var(--text-blush-muted)]">
          Payment · {paymentStatus[ticket.paymentStatus]}
        </p>
        {ticket.paymentStatus === "REJECTED" &&
          ticket.status !== "CANCELLED" && (
            <p className="mt-2 text-xs leading-5 text-[var(--feedback-warning)]">
              Contact the event club to resolve your payment before event
              check-in.
            </p>
          )}
        {ticket.checkedInAt &&
          ticket.status === "CONFIRMED" &&
          now !== null && Date.parse(ticket.endTime) <= now && (
            <Link
              href={`/my-tickets/feedback/${ticket.eventId}`}
              className="mt-4 inline-flex min-h-10 items-center border-b border-[var(--border-blush-strong)] px-1 text-sm underline-offset-4 hover:bg-[var(--text-blush)] hover:text-[var(--bg-cobalt)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-blush-strong)]"
            >
              Share event feedback
            </Link>
          )}
        {error && (
          <p role="alert" className="mt-4 text-sm text-[var(--text-error)]">
            {error}
          </p>
        )}
        {canCancel && (
          <div className="mt-5">
            {confirmCancel ? (
              <div
                className="flex flex-wrap items-center gap-3"
                role="group"
                aria-label={`Confirm cancellation for ${ticket.eventTitle}`}
              >
                <span className="text-sm">Cancel this registration?</span>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={busy}
                  onClick={cancelTicket}
                >
                  {busy ? "Cancelling…" : "Yes, cancel"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => setConfirmCancel(false)}
                >
                  Keep ticket
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmCancel(true)}
              >
                <TicketX aria-hidden="true" className="mr-2 size-4" />
                Cancel registration
              </Button>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-col items-center justify-center border-t border-[var(--border-blush)] pt-5 text-center md:border-l md:border-t-0 md:pl-5 md:pt-0">
        {canDisplayQr && qr ? (
          <img
            src={qr}
            alt={`Ticket QR code for ${ticket.eventTitle}`}
            width={200}
            height={200}
            className="size-44 bg-white p-2 sm:size-48"
          />
        ) : canDisplayQr ? (
          <p
            role="status"
            className="flex size-44 items-center justify-center bg-white p-5 text-xs text-black"
          >
            Preparing ticket code…
          </p>
        ) : (
          <div className="flex size-44 items-center justify-center border border-dashed border-[var(--border-blush)] px-5 text-xs leading-5 text-[var(--text-blush-muted)]">
            {ticket.status === "CANCELLED"
              ? "Cancelled ticket"
              : ticket.status === "WAITLISTED"
                ? "You’re on the waitlist"
                : ticket.paymentStatus === "PENDING_VERIFICATION"
                  ? "Payment pending"
                  : "Ticket QR not available"}
          </div>
        )}
        {canDisplayQr && qr && ticket.ticketCode && (
          <>
            <p className="mt-3 font-[var(--font-space-grotesk)] text-sm font-semibold tracking-wider">
              {ticket.ticketCode}
            </p>
            <p className="mt-1 text-xs text-[var(--text-blush-muted)]">
              Show this at the event entrance
            </p>
            <a
              href={qr}
              download={`${ticket.ticketCode}.png`}
              className="mt-3 inline-flex min-h-10 items-center border-b border-[var(--border-blush-strong)] px-2 text-xs hover:bg-[var(--text-blush)] hover:text-[var(--bg-cobalt)]"
            >
              Download QR for offline use
            </a>
          </>
        )}
        {ticket.status === "CONFIRMED" &&
          ticket.paymentStatus === "PENDING_VERIFICATION" && (
            <p className="mt-3 max-w-48 text-xs leading-5 text-[var(--text-blush-muted)]">
              Your QR pass will be available after the organizer verifies
              payment.
            </p>
          )}
        {ticket.status === "WAITLISTED" && (
          <p className="mt-2 max-w-44 text-xs leading-5 text-[var(--text-blush-muted)]">
            The organizer will contact you if a place opens up.
          </p>
        )}
      </div>
    </article>
  );
}
