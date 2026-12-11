"use client";

import { cn } from "@/src/lib/utils";
import { EventCard, EventCardProps, EventCardSkeleton } from "./event-card";

export interface EventGridProps {
  events?: EventCardProps[];
  isLoading?: boolean;
  emptyStateTitle?: string;
  emptyStateDescription?: string;
  className?: string;
}

/** Responsive event catalogue grid with a mobile-safe single-column floor. */
export function EventGrid({
  events = [],
  isLoading = false,
  emptyStateTitle = "No events found",
  emptyStateDescription = "Try changing the filters or check again later.",
  className,
}: EventGridProps) {
  if (isLoading) {
    return (
      <div
        aria-label="Loading events"
        className={cn(
          "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3",
          className,
        )}
      >
        {Array.from({ length: 6 }, (_, i) => (
          <EventCardSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (!events.length) {
    return (
      <div
        className={cn(
          "border-y border-[var(--border-blush)] px-5 py-14 text-center",
          className,
        )}
      >
        <h3 className="font-aalto text-3xl text-[var(--text-blush)]">
          {emptyStateTitle}
        </h3>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[var(--text-blush-muted)]">
          {emptyStateDescription}
        </p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3",
        className,
      )}
    >
      {events.map((event, i) => (
        <EventCard key={`${event.href ?? event.title}-${i}`} {...event} />
      ))}
    </div>
  );
}

EventGrid.displayName = "EventGrid";
