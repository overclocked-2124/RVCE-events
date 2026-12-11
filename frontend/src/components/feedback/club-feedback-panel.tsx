"use client";

import { useEffect, useState } from "react";
import { MessageSquareText, Star } from "lucide-react";
import { platformFetch } from "@/src/lib/platform-api";

export type ClubFeedback = {
  eventId: string;
  responseCount: number;
  averageRating: number | null;
  responses: { rating: number; comment: string | null; submittedAt: string }[];
};

type FeedbackRequest = <T>(action: string, input: object) => Promise<T>;

export function ClubFeedbackPanel({
  eventId,
  request = platformFetch,
}: {
  eventId: string;
  request?: FeedbackRequest;
}) {
  const [feedback, setFeedback] = useState<ClubFeedback | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    request<ClubFeedback>("club-feedback", { eventId })
      .then((result) => {
        if (active) setFeedback(result);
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

  return (
    <section
      className="mt-10 border-t-2 border-[var(--text-blush)] pt-4"
      aria-labelledby="event-feedback-title"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="event-feedback-title" className="font-aalto text-3xl">
            Event feedback
          </h2>
          <p className="mt-1 text-sm text-[var(--text-blush-muted)]">
            Ratings and notes from attendees who checked in.
          </p>
        </div>
        {feedback && feedback.responseCount > 0 && (
          <p
            className="flex shrink-0 items-center gap-1.5 text-sm"
            aria-label={`Average rating ${feedback.averageRating?.toFixed(1)} out of 5`}
          >
            <Star aria-hidden="true" className="size-4 fill-current" />
            <span className="tabular-nums font-semibold">
              {feedback.averageRating?.toFixed(1)}
            </span>
            <span className="text-[var(--text-blush-muted)]">/ 5</span>
          </p>
        )}
      </div>
      {error ? (
        <p role="alert" className="mt-4 text-sm text-[var(--feedback-error)]">
          {error}
        </p>
      ) : feedback ? (
        feedback.responseCount === 0 ? (
          <div className="mt-5 flex items-start gap-3 border-y border-[var(--border-blush)] py-5">
            <MessageSquareText
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-[var(--text-blush-muted)]"
            />
            <p className="text-sm text-[var(--text-blush-muted)]">
              Feedback will appear here after attendees share it.
            </p>
          </div>
        ) : (
          <>
            <p className="mt-3 text-sm text-[var(--text-blush-muted)]">
              {feedback.responseCount}{" "}
              {feedback.responseCount === 1 ? "response" : "responses"}
            </p>
            <ul className="mt-4 divide-y divide-[var(--border-blush)] border-y border-[var(--border-blush)]">
              {feedback.responses.map((item, index) => (
                <li key={`${item.submittedAt}-${index}`} className="py-4">
                  <div className="flex items-center justify-between gap-3">
                    <p
                      className="flex items-center gap-2 text-sm"
                      aria-label={`${item.rating} out of 5 stars`}
                    >
                      <Star
                        aria-hidden="true"
                        className="size-4 fill-current"
                      />
                      <span className="tabular-nums font-semibold">
                        {item.rating}/5
                      </span>
                    </p>
                    <time
                      className="text-xs text-[var(--text-blush-muted)]"
                      dateTime={item.submittedAt}
                    >
                      {new Intl.DateTimeFormat("en-IN", {
                        dateStyle: "medium",
                        timeZone: "Asia/Kolkata",
                      }).format(new Date(item.submittedAt))}
                    </time>
                  </div>
                  {item.comment && (
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6">
                      {item.comment}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            {feedback.responseCount > feedback.responses.length && (
              <p className="mt-3 text-xs text-[var(--text-blush-muted)]">
                Showing the latest {feedback.responses.length} comments.
              </p>
            )}
          </>
        )
      ) : (
        <p
          role="status"
          className="mt-4 text-sm text-[var(--text-blush-muted)]"
        >
          Loading feedback…
        </p>
      )}
    </section>
  );
}
