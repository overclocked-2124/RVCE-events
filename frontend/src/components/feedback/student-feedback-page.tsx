"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  FeedbackForm,
  type FeedbackValues,
} from "@/src/components/feedback/feedback-form";
import { platformFetch } from "@/src/lib/platform-api";

export type FeedbackStatus = {
  eventId: string;
  eventTitle: string;
  canSubmit: boolean;
  submitted: boolean;
  rating?: number | null;
  comment?: string | null;
  unavailableReason?: string | null;
};
type FeedbackRequest = <T>(action: string, input: object) => Promise<T>;

const unavailableCopy: Record<string, string> = {
  EVENT_NOT_ENDED: "Feedback will open after the event ends.",
  ATTENDANCE_REQUIRED:
    "Feedback is available to students who checked in at the event.",
  EVENT_UNAVAILABLE: "This event is not accepting feedback.",
};

export function StudentFeedbackPage({
  eventId,
  request = platformFetch,
}: {
  eventId: string;
  request?: FeedbackRequest;
}) {
  const [status, setStatus] = useState<FeedbackStatus | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    request<FeedbackStatus>("feedback-status", { eventId })
      .then((result) => {
        if (active) setStatus(result);
      })
      .catch((cause: unknown) => {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Feedback could not load.",
          );
      });
    return () => {
      active = false;
    };
  }, [eventId, request]);

  async function submit(values: FeedbackValues) {
    await request("feedback-submit", { eventId, ...values });
    setStatus((current) =>
      current
        ? {
            ...current,
            canSubmit: false,
            submitted: true,
            rating: values.rating,
          }
        : current,
    );
  }

  return (
    <main className="min-h-[70vh] bg-[var(--bg-cobalt)] text-[var(--text-blush)]">
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-8 sm:py-14 lg:px-12">
        <Link
          href="/my-tickets"
          className="text-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--border-blush-strong)]"
        >
          Back to my tickets
        </Link>
        <h1 className="mt-7 font-aalto text-5xl leading-none sm:text-6xl">
          Event feedback
        </h1>
        {status ? (
          <>
            <h2 className="mt-5 font-aalto text-3xl sm:text-4xl">
              {status.eventTitle}
            </h2>
            {status.canSubmit ? (
              <div className="mt-8 border-t border-[var(--border-blush)] pt-6">
                <FeedbackForm
                  eventTitle={status.eventTitle}
                  onSubmit={submit}
                />
              </div>
            ) : status.submitted ? (
              <section
                className="mt-8 border-y border-[var(--border-blush)] py-8"
                aria-live="polite"
              >
                <h3 className="font-aalto text-3xl">Feedback received</h3>
                <p className="mt-2 text-sm text-[var(--text-blush-muted)]">
                  You rated this event {status.rating} out of 5.
                </p>
              </section>
            ) : (
              <p
                role="status"
                className="mt-6 border-y border-[var(--border-blush)] py-6 text-sm text-[var(--text-blush-muted)]"
              >
                {unavailableCopy[status.unavailableReason ?? ""] ??
                  "Feedback is not available for this registration."}
              </p>
            )}
          </>
        ) : error ? (
          <p
            role="alert"
            className="mt-8 border-y border-[var(--border-blush)] py-6 text-sm"
          >
            {error}
          </p>
        ) : (
          <p
            role="status"
            className="mt-8 border-y border-[var(--border-blush)] py-6 text-sm text-[var(--text-blush-muted)]"
          >
            Loading event feedback…
          </p>
        )}
      </div>
    </main>
  );
}
