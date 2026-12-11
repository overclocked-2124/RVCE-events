/* eslint-disable @next/next/no-img-element -- ticket QR is generated as a local data URL for offline saving. */
"use client";

import { useEffect, useRef, useState } from "react";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import Link from "next/link";
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  MapPin,
  Download,
  TicketX,
} from "lucide-react";
import { Badge } from "@/src/components/ui/badge";
import { Button, buttonVariants } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";
import { platformFetch } from "@/src/lib/platform-api";
import {
  eventDateRangeLabel,
  eventTimeLabel,
  type PlatformTicket,
} from "@/src/components/events/platform-event";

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

export function TicketCard({
  ticket: initialTicket,
}: {
  ticket: PlatformTicket;
}) {
  const [ticket, setTicket] = useState(initialTicket);
  const [qr, setQr] = useState<{ code: string; data: string } | null>(null);
  const [qrFailed, setQrFailed] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [cancelError, setCancelError] = useState("");
  const [pointerMotion, setPointerMotion] = useState(false);
  const keepRef = useRef<HTMLButtonElement>(null);
  const statusRef = useRef<HTMLSpanElement>(null);
  const cancelled = useRef(false);
  const canCancel = ticket.status !== "CANCELLED" && !ticket.checkedInAt;
  const canDisplayQr = Boolean(
    ticket.ticketCode &&
    ticket.status === "CONFIRMED" &&
    (ticket.paymentStatus === "FREE" || ticket.paymentStatus === "VERIFIED"),
  );

  useEffect(() => {
    if (!canDisplayQr || !ticket.ticketCode) return;
    let active = true;
    const code = ticket.ticketCode;
    void import("qrcode")
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(code, {
          errorCorrectionLevel: "H",
          margin: 4,
          width: 360,
        }),
      )
      .then((data) => {
        if (active) setQr({ code, data });
      })
      .catch(() => {
        if (active) setQrFailed(true);
      });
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
    setCancelError("");
    try {
      const updated = await platformFetch<PlatformTicket>("ticket-cancel", {
        id: ticket.id,
      });
      cancelled.current = true;
      setTicket(updated);
      setConfirmCancel(false);
    } catch (cause) {
      setCancelError(
        cause instanceof Error
          ? cause.message
          : "This ticket could not be cancelled. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const qrData = qr?.code === ticket.ticketCode ? qr?.data : undefined;

  return (
    <article
      className={cn(
        "grid gap-4 rounded-2xl border border-border bg-card p-4 sm:p-6",
        canDisplayQr && "md:grid-cols-[minmax(0,1fr)_14rem]",
      )}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span
              ref={statusRef}
              tabIndex={-1}
              role="status"
              className="inline-block rounded-md focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <Badge variant="secondary" className="rounded-md">
                {ticketStatus[ticket.status]}
              </Badge>
            </span>
            <h2 className="mt-2 wrap-anywhere font-display text-2xl font-semibold leading-tight sm:text-3xl">
              <Link
                href={`/events/${ticket.eventSlug}`}
                className="underline decoration-transparent underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {ticket.eventTitle}
              </Link>
            </h2>
          </div>
          {ticket.checkedInAt && (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--feedback-success)]/35 px-2.5 py-1 text-xs text-[var(--feedback-success)]">
              <CheckCircle2 aria-hidden="true" className="size-3.5" />
              Attended
            </span>
          )}
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4 border-y border-border py-4 text-sm sm:gap-x-5">
          <div className="flex gap-3">
            <CalendarDays
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-[var(--muted-foreground)]"
            />
            <div>
              <dt className="text-xs text-[var(--muted-foreground)]">Date</dt>
              <dd className="mt-1">
                {eventDateRangeLabel(ticket.startTime, ticket.endTime)}
              </dd>
            </div>
          </div>
          <div className="flex gap-3">
            <Clock3
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-[var(--muted-foreground)]"
            />
            <div>
              <dt className="text-xs text-[var(--muted-foreground)]">Time</dt>
              <dd className="mt-1">
                {eventTimeLabel(ticket.startTime)} –{" "}
                {eventTimeLabel(ticket.endTime)} IST
              </dd>
            </div>
          </div>
          <div className="flex gap-3 col-span-2">
            <MapPin
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-[var(--muted-foreground)]"
            />
            <div>
              <dt className="text-xs text-[var(--muted-foreground)]">Venue</dt>
              <dd className="mt-1">{ticket.venueName}</dd>
            </div>
          </div>
        </dl>
        <p className="mt-4 text-xs text-[var(--muted-foreground)]">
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
          now !== null &&
          Date.parse(ticket.endTime) <= now && (
            <Link
              href={`/my-tickets/feedback/${ticket.eventId}`}
              className="mt-4 inline-flex min-h-10 items-center border-b border-[var(--border-strong)] px-1 text-sm underline-offset-4 hover:bg-primary hover:text-primary-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-strong)]"
            >
              Share event feedback
            </Link>
          )}
        <AlertDialog.Root
          open={confirmCancel}
          onOpenChange={(open) => {
            if (!busy) setConfirmCancel(open);
          }}
        >
          {canCancel && (
            <AlertDialog.Trigger
              render={
                <Button variant="outline" className="mt-4 min-h-11 px-3" />
              }
              onClick={(event) => {
                setPointerMotion(event.detail > 0);
                setCancelError("");
              }}
            >
              <TicketX aria-hidden="true" className="size-4" />
              Cancel registration
            </AlertDialog.Trigger>
          )}
          <AlertDialog.Portal>
            <AlertDialog.Backdrop
              className={cn(
                "fixed inset-0 z-40 bg-[var(--overlay)]",
                pointerMotion &&
                  "motion-safe:transition-opacity motion-safe:duration-[var(--motion-state)] data-starting-style:opacity-0 data-ending-style:opacity-0",
              )}
            />
            <AlertDialog.Viewport className="fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4">
              <AlertDialog.Popup
                initialFocus={keepRef}
                finalFocus={() =>
                  cancelled.current ? statusRef.current : true
                }
                className={cn(
                  "w-full max-w-md rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-lg sm:p-6",
                  pointerMotion &&
                    "motion-safe:transition-[opacity,transform] motion-safe:duration-[var(--motion-panel)] motion-safe:ease-[var(--ease-settle)] data-starting-style:translate-y-1 data-starting-style:opacity-0 data-ending-style:translate-y-1 data-ending-style:opacity-0",
                )}
              >
                <AlertDialog.Title className="font-display text-2xl font-semibold">
                  Cancel registration?
                </AlertDialog.Title>
                <AlertDialog.Description className="mt-2 text-sm leading-6 text-muted-foreground">
                  {ticket.status === "WAITLISTED"
                    ? `You will leave the waitlist for ${ticket.eventTitle}.`
                    : `Cancelling releases your place for ${ticket.eventTitle}.`}
                </AlertDialog.Description>
                {cancelError && (
                  <p role="alert" className="mt-3 text-sm text-destructive">
                    {cancelError}
                  </p>
                )}
                <div className="mt-5 flex flex-wrap gap-3">
                  <AlertDialog.Close
                    render={
                      <Button
                        ref={keepRef}
                        variant="outline"
                        disabled={busy}
                        className="min-h-11 px-4"
                      />
                    }
                  >
                    Keep ticket
                  </AlertDialog.Close>
                  <Button
                    type="button"
                    variant="destructive"
                    isLoading={busy}
                    onClick={cancelTicket}
                    className="min-h-11 px-4"
                  >
                    {busy ? "Cancelling…" : "Cancel registration"}
                  </Button>
                </div>
              </AlertDialog.Popup>
            </AlertDialog.Viewport>
          </AlertDialog.Portal>
        </AlertDialog.Root>
      </div>
      {canDisplayQr && (
        <div className="flex flex-col items-center justify-center border-t border-border pt-4 text-center md:border-l md:border-t-0 md:pl-4 md:pt-0">
          {qrData ? (
            <img
              src={qrData}
              alt={`Ticket QR code for ${ticket.eventTitle}`}
              width={192}
              height={192}
              className="motion-confirm size-44 rounded-lg border border-border bg-white sm:size-48"
            />
          ) : (
            <p
              role={qrFailed ? "alert" : "status"}
              className="grid size-44 place-items-center rounded-lg border border-border bg-muted p-4 text-sm text-muted-foreground sm:size-48"
            >
              {qrFailed
                ? "The QR could not load. Open your ticket email or ask the volunteer to check you in by name or USN."
                : "Preparing ticket code…"}
            </p>
          )}
          <p className="mt-3 font-display text-sm font-medium wrap-anywhere">
            {ticket.ticketCode}
          </p>
          {qrData && (
            <>
              <p className="mt-1 text-xs text-muted-foreground">
                Show this at the event entrance.
              </p>
              <a
                href={qrData}
                download={`${ticket.ticketCode}.png`}
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "mt-3 min-h-11 gap-2 px-3",
                )}
              >
                <Download aria-hidden="true" /> Download QR
              </a>
            </>
          )}
        </div>
      )}
      {!canDisplayQr &&
        (ticket.status === "WAITLISTED" ||
          ticket.paymentStatus === "PENDING_VERIFICATION") &&
        ticket.status !== "CANCELLED" && (
          <p className="rounded-lg border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
            {ticket.status === "WAITLISTED"
              ? "You’ll receive a ticket when a place opens up."
              : "Your QR pass will appear here after the organizer verifies payment."}
          </p>
        )}
    </article>
  );
}
