"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/src/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/src/components/ui/native-select";
import { EventGrid } from "./event-grid";
import type { EventCardProps } from "./event-card";
import type { PlatformEvent } from "./platform-event";

export interface EventsDirectoryProps {
  events: PlatformEvent[];
  initialSearchParams?: Record<string, string | string[] | undefined>;
}

const toQuery = (params: URLSearchParams) =>
  params.toString() ? `?${params}` : "";

function cardFor(event: PlatformEvent): EventCardProps {
  const start = new Date(event.startTime);
  return {
    title: event.title,
    club: event.clubName,
    date: new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(start),
    time: new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      minute: "2-digit",
    }).format(start),
    venue: event.venueName,
    category: event.category,
    points: event.aicteEligible ? event.aictePoints : 0,
    price: event.isPaid ? `₹${event.feeAmount}` : "Free",
    imageUrl: event.coverImageUrl || undefined,
    imageAlt: `${event.title} poster`,
    status: event.registeredCount >= event.capacity ? "sold-out" : "available",
    href: `/events/${event.slug}`,
  };
}

function initialQuery(
  input: EventsDirectoryProps["initialSearchParams"],
): URLSearchParams {
  const result = new URLSearchParams();
  for (const [key, raw] of Object.entries(input ?? {})) {
    if (Array.isArray(raw)) {
      if (raw[0]) result.set(key, raw[0]);
    } else if (raw) result.set(key, raw);
  }
  return result;
}

/** Renders a filterable catalog and persists its search state in the URL. */
export function EventsDirectory({
  events,
  initialSearchParams = {},
}: EventsDirectoryProps) {
  const [params, setParams] = useState(() => initialQuery(initialSearchParams));
  const [draftQuery, setDraftQuery] = useState(() => params.get("q") ?? "");
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  const categories = useMemo(
    () => Array.from(new Set(events.map((event) => event.category))).sort(),
    [events],
  );
  const venues = useMemo(
    () => Array.from(new Set(events.map((event) => event.venueName))).sort(),
    [events],
  );
  const category = params.get("category") ?? "";
  const venue = params.get("venue") ?? "";
  const price = params.get("price") ?? "";
  const aicte = params.get("aicte") === "true";
  const date = params.get("date") ?? "";

  useEffect(() => {
    const restore = () => {
      const next = new URLSearchParams(window.location.search);
      setParams(next);
      setDraftQuery(next.get("q") ?? "");
      setQuery(next.get("q") ?? "");
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const value = draftQuery.trim();
      setQuery(value);
      if (value === (params.get("q") ?? "")) return;
      const next = new URLSearchParams(params.toString());
      if (value) next.set("q", value);
      else next.delete("q");
      window.history.replaceState(
        window.history.state,
        "",
        `${window.location.pathname}${toQuery(next)}`,
      );
      setParams(next);
    }, 140);
    return () => window.clearTimeout(timeout);
  }, [draftQuery, params]);

  function updateParam(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${toQuery(next)}`,
    );
    setParams(next);
  }

  const filtered = useMemo(() => {
    const needle = query.toLowerCase();
    return events.filter((event) => {
      if (
        needle &&
        ![event.title, event.clubName, event.description, ...event.tags]
          .join(" ")
          .toLowerCase()
          .includes(needle)
      )
        return false;
      if (category && event.category !== category) return false;
      if (venue && event.venueName !== venue) return false;
      if (price === "free" && event.isPaid) return false;
      if (price === "paid" && !event.isPaid) return false;
      if (aicte && !event.aicteEligible) return false;
      if (
        date &&
        new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
          new Date(event.startTime),
        ) !== date
      )
        return false;
      return true;
    });
  }, [events, query, category, venue, price, aicte, date]);

  const hasFilters = Boolean(params.size);
  return (
    <div>
      <div className="grid grid-cols-2 items-end gap-x-3 gap-y-4 border-y border-[var(--border-blush)] py-4 lg:grid-cols-[minmax(16rem,1.3fr)_repeat(4,minmax(9rem,1fr))]">
        <label className="col-span-2 flex min-h-11 items-center gap-3 border border-[var(--border-blush)] px-3 lg:col-span-1 focus-within:border-[var(--border-blush-strong)]">
          <Search
            aria-hidden="true"
            className="size-4 shrink-0 text-[var(--text-blush-muted)]"
          />
          <span className="sr-only">Search events</span>
          <Input
            value={draftQuery}
            onChange={(e) => setDraftQuery(e.target.value)}
            placeholder="Search events, clubs, topics"
            className="h-11 min-w-0 flex-1 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0 placeholder:text-[var(--text-blush-muted)]"
          />
        </label>
        <label className="grid gap-1 text-xs text-[var(--text-blush-muted)]">
          <span>Category</span>
          <NativeSelect
            value={category}
            onChange={(e) => updateParam("category", e.target.value)}
            className="w-full rounded-lg bg-[var(--surface-dark)] text-[var(--text-blush)] [&>select]:h-11"
          >
            <NativeSelectOption value="">All categories</NativeSelectOption>
            {categories.map((item) => (
              <NativeSelectOption key={item}>{item}</NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <label className="grid gap-1 text-xs text-[var(--text-blush-muted)]">
          <span>Venue</span>
          <NativeSelect
            value={venue}
            onChange={(e) => updateParam("venue", e.target.value)}
            className="w-full rounded-lg bg-[var(--surface-dark)] text-[var(--text-blush)] [&>select]:h-11"
          >
            <NativeSelectOption value="">All venues</NativeSelectOption>
            {venues.map((item) => (
              <NativeSelectOption key={item}>{item}</NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <label className="grid gap-1 text-xs text-[var(--text-blush-muted)]">
          <span>Entry</span>
          <NativeSelect
            value={price}
            onChange={(e) => updateParam("price", e.target.value)}
            className="w-full rounded-lg bg-[var(--surface-dark)] text-[var(--text-blush)] [&>select]:h-11"
          >
            <NativeSelectOption value="">Any price</NativeSelectOption>
            <NativeSelectOption value="free">Free</NativeSelectOption>
            <NativeSelectOption value="paid">Paid</NativeSelectOption>
          </NativeSelect>
        </label>
        <label className="grid gap-1 text-xs text-[var(--text-blush-muted)]">
          <span>Date</span>
          <Input
            type="date"
            value={date}
            onChange={(e) => updateParam("date", e.target.value)}
            className="h-11 w-full bg-[var(--surface-dark)] text-[var(--text-blush)] [color-scheme:dark]"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 py-4">
        <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={aicte}
            onChange={(e) =>
              updateParam("aicte", e.target.checked ? "true" : "")
            }
            className="size-4 accent-[var(--text-blush)]"
          />
          AICTE points eligible
        </label>
        <div className="flex items-center gap-4 text-sm text-[var(--text-blush-muted)]">
          <span aria-live="polite">
            {filtered.length} {filtered.length === 1 ? "event" : "events"}
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                const next = new URLSearchParams();
                window.history.replaceState(
                  window.history.state,
                  "",
                  window.location.pathname,
                );
                setParams(next);
                setDraftQuery("");
                setQuery("");
              }}
              className="inline-flex min-h-10 items-center gap-1 underline underline-offset-4 hover:text-[var(--text-blush)]"
            >
              <X aria-hidden="true" className="size-4" />
              Clear filters
            </button>
          )}
        </div>
      </div>
      {events.length === 0 ? (
        <EventGrid
          events={[]}
          emptyStateTitle="No events have been published yet"
          emptyStateDescription="When RVCE clubs publish their next event, it will appear here."
        />
      ) : (
        <EventGrid
          events={filtered.map(cardFor)}
          emptyStateTitle="No events match these filters"
          emptyStateDescription="Clear a filter or try a different search."
        />
      )}
    </div>
  );
}
