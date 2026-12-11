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
        "group relative flex h-full flex-col overflow-hidden border border-[var(--border-blush)] bg-[var(--surface-dark)]",
        className,
      )}
    >
      <div className="relative aspect-[16/9] overflow-hidden bg-[var(--surface-card)]">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={imageAlt ?? `${title} event`}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 motion-reduce:transition-none group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full flex-col justify-center bg-[var(--surface-dark-raised)] p-4 sm:p-5">
            <p className="mt-2 font-aalto text-4xl leading-none text-[var(--text-blush)] sm:text-5xl">
              {date}
            </p>
            <p className="mt-2 max-w-[92%] text-sm text-[var(--text-blush-muted)]">
              {venue} · {time}
            </p>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap gap-2 p-3 sm:p-4">
          <Badge className="rounded-sm bg-[var(--text-blush)] text-[var(--bg-cobalt)]">
            {category}
          </Badge>
          {points > 0 && (
            <Badge
              variant="outline"
              className="rounded-sm border-[var(--border-blush-strong)] bg-[var(--surface-dark)] text-[var(--text-blush)]"
            >
              <Sparkles aria-hidden="true" className="mr-1 size-3" />
              {points} AICTE points
            </Badge>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <p className="font-[var(--font-space-grotesk)] text-xs text-[var(--text-blush-muted)]">
          {club}
        </p>
        <h3 className="mt-2 font-aalto text-3xl leading-[0.95] text-[var(--text-blush)] sm:text-4xl">
          {href ? (
            <Link
              href={href}
              className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-blush-strong)]"
            >
              <span className="absolute inset-0" aria-hidden="true" />
              <span className="relative">{title}</span>
            </Link>
          ) : (
            title
          )}
        </h3>

        {imageUrl && (
          <dl className="mt-5 grid gap-2 border-t border-[var(--border-blush)] pt-4 text-sm">
            <div className="flex min-w-0 items-center gap-2">
              <CalendarDays
                aria-hidden="true"
                className="size-4 shrink-0 text-[var(--text-blush-muted)]"
              />
              <dd className="min-w-0 break-words">
                {date}{" "}
                <span className="text-[var(--text-blush-muted)]">· {time}</span>
              </dd>
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <MapPin
                aria-hidden="true"
                className="size-4 shrink-0 text-[var(--text-blush-muted)]"
              />
              <dd className="min-w-0 break-words">{venue}</dd>
            </div>
          </dl>
        )}

        <div className="relative mt-auto flex items-end justify-between gap-3 pt-5">
          <div>
            <p className="text-xs text-[var(--text-blush-muted)]">Entry</p>
            <p className="font-[var(--font-space-grotesk)] text-lg font-semibold tabular-nums">
              {price}
            </p>
            {status !== "available" && (
              <p className="mt-1 text-xs text-[var(--text-blush-muted)]">
                {availabilityCopy[status]}
              </p>
            )}
          </div>
          {href ? (
            <span
              aria-hidden="true"
              className="inline-flex min-h-10 items-center gap-2 border-b border-[var(--border-blush-strong)] px-1 text-sm font-medium text-[var(--text-blush)] group-hover:bg-[var(--text-blush)] group-hover:px-3 group-hover:text-[var(--bg-cobalt)] group-focus-within:bg-[var(--text-blush)] group-focus-within:px-3 group-focus-within:text-[var(--bg-cobalt)]"
            >
              {label}
              <ArrowUpRight className="size-4" />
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
        "overflow-hidden border border-[var(--border-blush)] bg-[var(--surface-dark)]",
        className,
      )}
    >
      <div className="aspect-[16/9] animate-pulse bg-[var(--surface-card)]" />
      <div className="space-y-3 p-5">
        <div className="h-3 w-2/5 animate-pulse bg-[var(--surface-blush-subtle)]" />
        <div className="h-8 w-4/5 animate-pulse bg-[var(--surface-blush-subtle)]" />
        <div className="h-4 w-3/5 animate-pulse bg-[var(--surface-blush-subtle)]" />
      </div>
    </div>
  );
}
