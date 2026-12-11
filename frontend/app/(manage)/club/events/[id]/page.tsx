"use client";

import { use, useEffect, useState } from "react";
import { Button } from "@/src/components/ui/button";
import { ClubFeedbackPanel } from "@/src/components/feedback/club-feedback-panel";
import { platformFetch } from "@/src/lib/platform-api";

type Event = {
  id: string;
  title: string;
  slug: string;
  status: "DRAFT" | "PUBLISHED" | "CANCELLED";
  registrationClosed: boolean;
  scannerUsername?: string;
  startTime: string;
  venueName: string;
  aicteEligible: boolean;
};
type Attendee = {
  id: string;
  studentName?: string;
  usn?: string;
  email?: string;
  status: string;
  paymentStatus: string;
  paymentScreenshotUrl?: string;
  utr?: string;
  checkedInAt?: string;
};

export default function ManageEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [event, setEvent] = useState<Event | null>(null);
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [scannerUser, setScannerUser] = useState("");
  const [scannerPassword, setScannerPassword] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [showCancel, setShowCancel] = useState(false);
  useEffect(() => {
    void Promise.all([
      platformFetch<Event>("club-event", { id }),
      platformFetch<Attendee[]>("club-attendees", { eventId: id }),
    ])
      .then(([e, a]) => {
        setEvent(e);
        setAttendees(a);
      })
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : "Could not load event."),
      );
  }, [id]);
  async function mutate(action: string, input: unknown) {
    setBusy(action);
    setError("");
    try {
      const next = await platformFetch<Event>(action, input as object);
      setEvent(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusy("");
    }
  }
  async function payment(id: string, decision: "VERIFIED" | "REJECTED") {
    setBusy(id);
    try {
      const updated = await platformFetch<Attendee>("club-payment", {
        id,
        decision,
      });
      setAttendees((list) =>
        list.map((item) => (item.id === id ? updated : item)),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment update failed.");
    } finally {
      setBusy("");
    }
  }
  async function exportReport() {
    setBusy("report");
    try {
      const report = await platformFetch<{
        event: Event;
        attendees: {
          studentName: string;
          usn: string;
          checkedInAt: string;
          points: number;
        }[];
      }>("club-report", { eventId: id });
      const rows = [
        [
          "Event",
          "Event date (IST)",
          "Venue",
          "Student",
          "USN",
          "Checked in at (IST)",
          "Points awarded",
        ],
        ...report.attendees.map((a) => [
          report.event.title,
          reportDate.format(new Date(report.event.startTime)),
          report.event.venueName,
          a.studentName,
          a.usn,
          reportDate.format(new Date(a.checkedInAt)),
          a.points,
        ]),
      ];
      const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([csv], { type: "text/csv;charset=utf-8" }),
      );
      link.download = `${report.event.slug}-aicte-report.csv`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Report download failed.");
    } finally {
      setBusy("");
    }
  }
  if (!event)
    return (
      <main className="mx-auto max-w-5xl px-5 py-10">
        {error || "Loading event…"}
      </main>
    );
  return (
    <main className="mx-auto max-w-6xl px-5 py-9 md:px-10">
      <a href="/club/portal" className="text-sm underline underline-offset-4">
        ← Club workspace
      </a>
      <header className="mt-7 flex flex-wrap items-end justify-between gap-5 border-b border-[var(--border-blush)] pb-6">
        <div>
          <p className="font-sans-editorial text-sm text-[var(--text-blush-muted)]">
            {event.status}
            {event.registrationClosed ? " · REGISTRATION CLOSED" : ""}
          </p>
          <h1 className="mt-2 font-aalto text-5xl">{event.title}</h1>
          <p className="mt-2 text-[var(--text-blush-muted)]">
            {new Date(event.startTime).toLocaleString()} · {event.venueName}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/club/events/${id}/edit`}
            className="inline-flex h-9 items-center rounded-md border border-[var(--border-blush)] px-3 text-sm underline-offset-4 hover:underline"
          >
            Edit event
          </a>
          {event.status === "DRAFT" && (
            <Button
              isLoading={busy === "club-publish"}
              onClick={() => mutate("club-publish", { id })}
            >
              Publish
            </Button>
          )}
          {event.status === "PUBLISHED" && !event.registrationClosed && (
            <Button
              variant="outline"
              isLoading={busy === "club-close"}
              onClick={() => mutate("club-close", { id })}
            >
              Close registration
            </Button>
          )}
          {event.aicteEligible && (
            <Button
              variant="outline"
              isLoading={busy === "report"}
              onClick={exportReport}
            >
              Download AICTE report
            </Button>
          )}
        </div>
      </header>
      {error && (
        <p role="alert" className="mt-4 text-sm text-red-200">
          {error}
        </p>
      )}
      <ClubFeedbackPanel eventId={id} />
      <section className="mt-8 border-t-2 border-[var(--text-blush)] pt-4">
        <h2 className="font-aalto text-3xl">Scanner access</h2>
        <p className="mt-2 text-sm text-[var(--text-blush-muted)]">
          Create event-scoped credentials for volunteers. They only see check-in
          data for this event.
        </p>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy("scanner");
            try {
              const updated = await platformFetch<Event>("club-save", {
                id,
                scannerUsername: scannerUser,
                scannerPassword,
              });
              setEvent(updated);
              setScannerPassword("");
              setError("Scanner access updated.");
            } catch (err) {
              setError(
                err instanceof Error
                  ? err.message
                  : "Could not update scanner access.",
              );
            } finally {
              setBusy("");
            }
          }}
        >
          <input
            required
            aria-label="Scanner username"
            placeholder={event.scannerUsername ?? "Scanner username"}
            value={scannerUser}
            onChange={(e) => setScannerUser(e.target.value)}
            className={input}
          />
          <input
            aria-label="New scanner password"
            type="password"
            minLength={8}
            placeholder="New scanner password"
            value={scannerPassword}
            onChange={(e) => setScannerPassword(e.target.value)}
            className={input}
          />
          <Button variant="outline" isLoading={busy === "scanner"}>
            Save access
          </Button>
        </form>
      </section>
      <section className="mt-10 border-t-2 border-[var(--text-blush)] pt-4">
        <h2 className="font-aalto text-3xl">
          Attendees{" "}
          <span className="font-sans-editorial text-base">
            {attendees.length}
          </span>
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-[var(--border-blush)] text-[var(--text-blush-muted)]">
              <tr>
                <th className="py-2 font-normal">Attendee</th>
                <th className="font-normal">USN</th>
                <th className="font-normal">Payment</th>
                <th className="font-normal">Attendance</th>
                <th className="font-normal">Payment decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-blush)]">
              {attendees.map((a) => (
                <tr key={a.id}>
                  <td className="py-3">
                    {a.studentName ?? a.email ?? "Student"}
                    {a.paymentScreenshotUrl && (
                      <a
                        className="ml-2 underline"
                        target="_blank"
                        rel="noreferrer"
                        href={a.paymentScreenshotUrl}
                      >
                        Proof
                      </a>
                    )}
                    {a.utr && (
                      <span className="ml-2 text-xs text-[var(--text-blush-muted)]">
                        UTR {a.utr}
                      </span>
                    )}
                  </td>
                  <td>{a.usn ?? "—"}</td>
                  <td>{a.paymentStatus}</td>
                  <td>
                    {a.checkedInAt
                      ? new Date(a.checkedInAt).toLocaleString()
                      : "Not checked in"}
                  </td>
                  <td>
                    {a.paymentStatus === "PENDING_VERIFICATION" ? (
                      <div className="flex gap-2">
                        <Button
                          size="xs"
                          isLoading={busy === a.id}
                          onClick={() => payment(a.id, "VERIFIED")}
                        >
                          Verify
                        </Button>
                        <Button
                          size="xs"
                          variant="destructive"
                          isLoading={busy === a.id}
                          onClick={() => payment(a.id, "REJECTED")}
                        >
                          Reject
                        </Button>
                      </div>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {attendees.length === 0 && (
            <p className="py-5 text-sm text-[var(--text-blush-muted)]">
              No registrations yet.
            </p>
          )}
        </div>
      </section>
      <section className="mt-10 border-t border-[var(--border-blush)] pt-5">
        <h2 className="font-aalto text-2xl">Event lifecycle</h2>
        <Button
          variant="destructive"
          className="mt-4"
          onClick={() => setShowCancel((value) => !value)}
        >
          Cancel event
        </Button>
        {showCancel && (
          <form
            className="mt-4 max-w-xl"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!cancelReason.trim()) return;
              await mutate("club-cancel", { id, reason: cancelReason });
              setShowCancel(false);
              setCancelReason("");
            }}
          >
            <label className="block text-sm" htmlFor="cancel-reason">
              Reason shared with registered attendees
              <textarea
                id="cancel-reason"
                required
                minLength={5}
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
                rows={3}
                className="mt-2 w-full rounded-md border border-[var(--border-blush)] bg-[var(--surface-dark)] p-3"
              />
            </label>
            <Button
              type="submit"
              variant="destructive"
              className="mt-3"
              isLoading={busy === "club-cancel"}
            >
              Confirm cancellation
            </Button>
          </form>
        )}
      </section>
    </main>
  );
}
const input =
  "h-10 w-full rounded-md border border-[var(--border-blush)] bg-[var(--surface-dark)] px-3 text-sm";

const reportDate = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

function csvCell(cell: string | number | null | undefined): string {
  const text = String(cell ?? "");
  const literal = /^[\s]*[=+@-]/.test(text) ? `'${text}` : text;
  return `"${literal.replaceAll('"', '""')}"`;
}
