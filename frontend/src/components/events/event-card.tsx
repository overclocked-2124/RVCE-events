"use client";

/* eslint-disable @next/next/no-img-element -- Storybook's Vite renderer cannot render next/image. */

import Link from "next/link";
import { ArrowUpRight, CalendarDays, MapPin, Sparkles } from "lucide-react";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";

/** Categories supported by the RVCE Events catalogue. */
export const eventCategories = [
  "Technical",
  "Cultural",
  "Sports",
  "Hackathon",
  "Workshop",
] as const;
export type EventCategory = (typeof eventCategories)[number];
export type EventAvailability = "available" | "fast-filling" | "sold-out";

/** Data and optional behaviour used to render an event summary. */
export interface EventCardProps {
  title: string;
  club: string;
  date: string;
  time: string;
  venue: string;
  category: string;
  points: number;
  price: string;
  imageUrl?: string;
  imageAlt?: string;
  status?: EventAvailability;
  actionLabel?: string;
  onAction?: () => void;
  href?: string;
  className?: string;
}

const availabilityCopy: Record<
  Exclude<EventAvailability, "available">,
  string
> = {
  "fast-filling": "Few places left",
  "sold-out": "Fully booked",
};

/** Renders one event as a campus noticeboard listing. */
export function EventCard({
  title,
  club,
  date,
  time,
  venue,
  category,
  points,
  price,
  imageUrl,
  imageAlt,
  status = "available",
  actionLabel,
  onAction,
  href,
  className,
}: EventCardProps) {
  const label =
    actionLabel ?? (status === "sold-out" ? "See event" : "Event details");

  return (
    <article
      className={cn(
        "group relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring motion-safe:transition-colors hover:border-[var(--border-strong)]",
        className,
      )}
    >
      <div
        className={cn(
          "relative overflow-hidden border-b border-border bg-muted",
          imageUrl && "aspect-video",
        )}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={imageAlt ?? `${title} event`}
            loading="lazy"
            className="event-poster h-full w-full object-cover"
          />
        ) : (
          <div className="px-4 py-4 sm:px-5">
            <p className="wrap-anywhere font-display text-xl font-semibold leading-tight text-primary sm:text-2xl">
              {date}
            </p>
            <p className="mt-1 wrap-anywhere text-sm text-muted-foreground">
              {time} · {venue}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap gap-2">
          <Badge
            variant="secondary"
            className="h-auto min-h-5 max-w-full wrap-anywhere whitespace-normal rounded-md px-2 py-0.5"
          >
            {category}
          </Badge>
          {points > 0 && (
            <Badge
              variant="outline"
              className="rounded-md border-border bg-card text-primary"
            >
              <Sparkles aria-hidden="true" className="mr-1 size-3" />
              {points} AICTE points
            </Badge>
          )}
        </div>
        <p className="wrap-anywhere text-xs font-medium text-muted-foreground">
          {club}
        </p>
        <h3 className="mt-2 wrap-anywhere font-display text-xl font-semibold leading-tight text-card-foreground sm:text-2xl">
          {href ? (
            <Link href={href} className="rounded-sm focus-visible:outline-none">
              <span className="absolute inset-0" aria-hidden="true" />
              <span className="relative">{title}</span>
            </Link>
          ) : (
            title
          )}
        </h3>

        {imageUrl && (
          <dl className="mt-5 grid gap-2 border-t border-[var(--border)] pt-4 text-sm">
            <div className="flex min-w-0 items-center gap-2">
              <CalendarDays
                aria-hidden="true"
                className="size-4 shrink-0 text-[var(--muted-foreground)]"
              />
              <dt className="sr-only">Date and time</dt>
              <dd className="min-w-0 break-words">
                {date}{" "}
                <span className="text-[var(--muted-foreground)]">· {time}</span>
              </dd>
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <MapPin
                aria-hidden="true"
                className="size-4 shrink-0 text-[var(--muted-foreground)]"
              />
              <dt className="sr-only">Venue</dt>
              <dd className="min-w-0 break-words">{venue}</dd>
            </div>
          </dl>
        )}

        <div className="relative mt-auto flex items-end justify-between gap-3 pt-5">
          <div>
            <p className="text-xs text-[var(--muted-foreground)]">Entry</p>
            <p className="font-[var(--font-space-grotesk)] text-lg font-semibold tabular-nums">
              {price}
            </p>
            {status !== "available" && (
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                {availabilityCopy[status]}
              </p>
            )}
          </div>
          {href ? (
            <span
              aria-hidden="true"
              className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap text-sm font-medium text-primary underline-offset-4 group-hover:underline group-focus-within:underline"
            >
              {label}
              <ArrowUpRight className="action-arrow size-4" />
            </span>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onAction}
              disabled={status === "sold-out"}
            >
              {label}
              <ArrowUpRight aria-hidden="true" className="ml-2 size-4" />
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

/** Displays a layout-preserving loading placeholder for an event card. */
export function EventCardSkeleton({
  className,
}: Pick<EventCardProps, "className">) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading event"
      className={cn(
        "overflow-hidden rounded-2xl border border-border bg-card",
        className,
      )}
    >
      <div className="aspect-[16/9] animate-pulse bg-[var(--surface-accent)]" />
      <div className="space-y-3 p-5">
        <div className="h-3 w-2/5 animate-pulse bg-[var(--surface-subtle)]" />
        <div className="h-8 w-4/5 animate-pulse bg-[var(--surface-subtle)]" />
        <div className="h-4 w-3/5 animate-pulse bg-[var(--surface-subtle)]" />
      </div>
    </div>
  );
}
