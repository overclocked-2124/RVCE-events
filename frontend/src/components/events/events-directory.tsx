"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/src/components/ui/native-select";
import { EventGrid } from "./event-grid";
import type { EventCardProps } from "./event-card";
import {
  eventDateLabel,
  eventDateRangeLabel,
  eventTimeLabel,
  type PlatformEvent,
} from "./platform-event";

export interface EventsDirectoryProps {
  events: PlatformEvent[];
  initialSearchParams?: Record<string, string | string[] | undefined>;
}

const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const toQuery = (params: URLSearchParams) =>
  params.toString() ? `?${params}` : "";

function cardFor(event: PlatformEvent): EventCardProps {
  return {
    title: event.title,
    club: event.clubName,
    date: eventDateRangeLabel(event.startTime, event.endTime),
    time: eventTimeLabel(event.startTime),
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
  const searchRef = useRef<HTMLInputElement>(null);
  const filtersRef = useRef<HTMLButtonElement>(null);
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
  const rawDate = params.get("date") ?? "";
  const date =
    /^\d{4}-\d{2}-\d{2}$/.test(rawDate) && Number.isFinite(Date.parse(rawDate))
      ? rawDate
      : "";
  const filters = [
    { key: "category", label: category },
    { key: "venue", label: venue },
    {
      key: "price",
      label:
        price === "free" ? "Free entry" : price === "paid" ? "Paid entry" : "",
    },
    {
      key: "date",
      label: date ? eventDateLabel(`${date}T12:00:00+05:30`) : "",
    },
    { key: "aicte", label: aicte ? "AICTE points" : "" },
  ].filter(({ label }) => label);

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
        (date < dateFormatter.format(new Date(event.startTime)) ||
          date > dateFormatter.format(new Date(event.endTime)))
      )
        return false;
      return true;
    });
  }, [events, query, category, venue, price, aicte, date]);

  const hasFilters = Boolean(filters.length || draftQuery);
  return (
    <div>
      <Collapsible.Root className="rounded-xl border border-border bg-card p-3 sm:p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:gap-3">
          <label className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-input bg-background px-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
            <Search
              aria-hidden="true"
              className="size-4 shrink-0 text-[var(--muted-foreground)]"
            />
            <span className="sr-only">Search events</span>
            <Input
              ref={searchRef}
              value={draftQuery}
              type="search"
              autoComplete="off"
              onChange={(e) => setDraftQuery(e.target.value)}
              placeholder="Search events"
              className="h-11 min-w-0 flex-1 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            />
          </label>
          <Collapsible.Trigger
            render={
              <Button
                ref={filtersRef}
                variant="outline"
                className="group min-h-11 gap-1.5 px-2.5 sm:px-3"
              />
            }
          >
            <SlidersHorizontal aria-hidden="true" className="hidden sm:block" />
            Filters
            <ChevronDown
              aria-hidden="true"
              className="size-4 group-aria-expanded:rotate-180 motion-safe:transition-transform motion-safe:duration-[var(--motion-state)]"
            />
          </Collapsible.Trigger>
        </div>
        <Collapsible.Panel>
          <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-border pt-3 lg:grid-cols-4">
            <label className="grid min-w-0 gap-1 text-xs text-muted-foreground">
              <span>Category</span>
              <NativeSelect
                value={category}
                onChange={(e) => updateParam("category", e.target.value)}
                className="w-full rounded-lg bg-[var(--surface-panel)] text-[var(--foreground)] [&>select]:h-11"
              >
                <NativeSelectOption value="">All categories</NativeSelectOption>
                {categories.map((item) => (
                  <NativeSelectOption key={item}>{item}</NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
            <label className="grid min-w-0 gap-1 text-xs text-muted-foreground">
              <span>Venue</span>
              <NativeSelect
                value={venue}
                onChange={(e) => updateParam("venue", e.target.value)}
                className="w-full rounded-lg bg-[var(--surface-panel)] text-[var(--foreground)] [&>select]:h-11"
              >
                <NativeSelectOption value="">All venues</NativeSelectOption>
                {venues.map((item) => (
                  <NativeSelectOption key={item}>{item}</NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
            <label className="grid min-w-0 gap-1 text-xs text-muted-foreground">
              <span>Entry</span>
              <NativeSelect
                value={price}
                onChange={(e) => updateParam("price", e.target.value)}
                className="w-full rounded-lg bg-[var(--surface-panel)] text-[var(--foreground)] [&>select]:h-11"
              >
                <NativeSelectOption value="">Any price</NativeSelectOption>
                <NativeSelectOption value="free">Free</NativeSelectOption>
                <NativeSelectOption value="paid">Paid</NativeSelectOption>
              </NativeSelect>
            </label>
            <label className="grid min-w-0 gap-1 text-xs text-muted-foreground">
              <span>Date</span>
              <Input
                type="date"
                value={date}
                onChange={(e) => updateParam("date", e.target.value)}
                className="h-11 w-full bg-[var(--surface-panel)] text-[var(--foreground)]"
              />
            </label>
            <label className="col-span-2 inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm lg:col-span-4">
              <input
                type="checkbox"
                checked={aicte}
                onChange={(e) =>
                  updateParam("aicte", e.target.checked ? "true" : "")
                }
                className="size-4 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2"
              />
              AICTE points eligible
            </label>
          </div>
        </Collapsible.Panel>
      </Collapsible.Root>
      {filters.length > 0 && (
        <ul
          aria-label="Active filters"
          className="mt-3 flex flex-wrap gap-x-2 gap-y-1"
        >
          {filters.map(({ key, label }) => (
            <li key={key} className="max-w-full">
              <Button
                variant="secondary"
                className="h-auto min-h-11 max-w-full justify-start whitespace-normal px-2.5 text-left"
                aria-label={`Remove ${label} filter`}
                onClick={() => {
                  filtersRef.current?.focus();
                  updateParam(key, "");
                }}
              >
                <span className="wrap-anywhere">{label}</span>
                <X aria-hidden="true" className="size-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex min-h-16 items-center justify-between gap-4 py-3 text-sm text-muted-foreground">
        <span aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "event" : "events"}
        </span>
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              const next = new URLSearchParams(params);
              for (const key of [
                "q",
                "category",
                "venue",
                "price",
                "date",
                "aicte",
              ])
                next.delete(key);
              window.history.replaceState(
                window.history.state,
                "",
                `${window.location.pathname}${toQuery(next)}`,
              );
              searchRef.current?.focus();
              setParams(next);
              setDraftQuery("");
              setQuery("");
            }}
            className="inline-flex min-h-10 items-center gap-1 underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <X aria-hidden="true" className="size-4" />
            Clear filters
          </button>
        )}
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
