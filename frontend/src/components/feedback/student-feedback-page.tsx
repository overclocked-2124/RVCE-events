"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  FeedbackForm,
  type FeedbackValues,
} from "@/src/components/feedback/feedback-form";
import { platformFetch } from "@/src/lib/platform-api";
import { Button } from "@/src/components/ui/button";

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
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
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
      })
      .finally(() => {
        if (active) setRetrying(false);
      });
    return () => {
      active = false;
    };
  }, [eventId, request, attempt]);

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
    <main className="min-h-[70vh] bg-[var(--background)] text-[var(--foreground)]">
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-8 sm:py-14 lg:px-12">
        <Link
          href="/my-tickets"
          className="text-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--border-strong)]"
        >
          Back to my tickets
        </Link>
        <h1 className="mt-7 font-display text-5xl leading-none sm:text-6xl">
          Event feedback
        </h1>
        {status ? (
          <>
            <h2 className="mt-5 font-display text-3xl sm:text-4xl">
              {status.eventTitle}
            </h2>
            {status.canSubmit ? (
              <div className="mt-8 border-t border-[var(--border)] pt-6">
                <FeedbackForm
                  eventTitle={status.eventTitle}
                  onSubmit={submit}
                />
              </div>
            ) : status.submitted ? (
              <section
                className="motion-confirm mt-8 rounded-xl border border-border bg-card p-6"
                aria-live="polite"
              >
                <h3 className="font-display text-3xl">Feedback received</h3>
                <p className="mt-2 text-sm text-[var(--muted-foreground)]">
                  You rated this event {status.rating} out of 5.
                </p>
              </section>
            ) : (
              <p
                role="status"
                className="mt-6 border-y border-[var(--border)] py-6 text-sm text-[var(--muted-foreground)]"
              >
                {unavailableCopy[status.unavailableReason ?? ""] ??
                  "Feedback is not available for this registration."}
              </p>
            )}
          </>
        ) : error ? (
          <div className="mt-8 rounded-xl border border-border bg-card p-5">
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
            <Button
              type="button"
              variant="outline"
              isLoading={retrying}
              onClick={() => {
                setRetrying(true);
                setAttempt((value) => value + 1);
              }}
              className="mt-4 min-h-11"
            >
              {retrying ? "Loading feedback…" : "Try again"}
            </Button>
          </div>
        ) : (
          <p
            role="status"
            className="mt-8 border-y border-[var(--border)] py-6 text-sm text-[var(--muted-foreground)]"
          >
            Loading event feedback…
          </p>
        )}
      </div>
    </main>
  );
}
