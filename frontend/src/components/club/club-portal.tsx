"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Tabs } from "@base-ui/react/tabs";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowUpRight,
  CalendarDays,
  Plus,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Badge } from "@/src/components/ui/badge";
import { Button, buttonVariants } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/src/components/ui/native-select";
import { eventDateLabel } from "@/src/components/events/platform-event";
import { platformFetch } from "@/src/lib/platform-api";
import { cn } from "@/src/lib/utils";
import { ClubProfileEditor } from "./club-profile-editor";

const loginSchema = z.object({
  username: z.string().min(1, "Enter your club username"),
  password: z.string().min(1, "Enter your password"),
});
type LoginValues = z.infer<typeof loginSchema>;

type ClubPortalProps = { initialView?: "login" | "workspace" };
type ClubEvent = {
  id: string;
  title: string;
  startTime: string;
  venueName: string;
  status: "DRAFT" | "PUBLISHED" | "CANCELLED";
  registeredCount: number;
  isPaid: boolean;
  registrationClosed: boolean;
};
const workspaceTab =
  "relative min-h-11 px-2 text-sm font-medium text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 data-active:text-primary data-active:after:absolute data-active:after:inset-x-0 data-active:after:bottom-0 data-active:after:h-0.5 data-active:after:bg-primary";

/** Club workspace shell. API routes are intentionally centralized for contract alignment. */
export function ClubPortal({ initialView = "login" }: ClubPortalProps) {
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(
    initialView === "workspace",
  );
  const [eventsError, setEventsError] = useState("");
  const [activeAction, setActiveAction] = useState("");
  const [eventFilter, setEventFilter] = useState("current");
  const loadEvents = useCallback(async () => {
    setEventsLoading(true);
    setEventsError("");
    try {
      setEvents(await platformFetch<ClubEvent[]>("club-events"));
    } catch (error) {
      setEventsError(
        error instanceof Error ? error.message : "Could not load club events.",
      );
    } finally {
      setEventsLoading(false);
    }
  }, []);
  useEffect(() => {
    if (initialView !== "workspace") return;
    void platformFetch<ClubEvent[]>("club-events")
      .then((loadedEvents) => setEvents(loadedEvents))
      .catch((error: unknown) =>
        setEventsError(
          error instanceof Error
            ? error.message
            : "Could not load club events.",
        ),
      )
      .finally(() => setEventsLoading(false));
  }, [initialView]);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  async function signIn(values: LoginValues) {
    setBusy(true);
    setNotice("");
    try {
      await platformFetch("club-login", values);
      window.location.assign("/club/portal");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Sign in failed.");
      setBusy(false);
    }
  }

  async function eventAction(
    action: "club-publish" | "club-close",
    id: string,
  ) {
    setActiveAction(`${action}:${id}`);
    setNotice("");
    try {
      const event = await platformFetch<ClubEvent>(action, { id });
      setEvents((current) =>
        current.map((item) => (item.id === id ? event : item)),
      );
      setNotice(
        action === "club-publish" ? "Event published." : "Registration closed.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "The event could not be updated.",
      );
    } finally {
      setActiveAction("");
    }
  }

  if (initialView === "login")
    return (
      <main className="mx-auto grid min-h-[78vh] w-full max-w-6xl items-center gap-12 px-5 py-12 md:grid-cols-[1fr_420px] md:px-10">
        <section className="max-w-xl">
          <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">
            Manage your club’s events
          </h1>
          <p className="mt-6 max-w-md text-base leading-7 text-[var(--muted-foreground)]">
            Sign in with the credentials issued to your club to manage events,
            registration and attendance.
          </p>
        </section>
        <form
          onSubmit={handleSubmit(signIn)}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface-panel)] p-6 sm:p-8"
        >
          <h2 className="font-display text-3xl">Club sign in</h2>
          <label className="mt-7 block text-sm" htmlFor="club-user">
            Club username
          </label>
          <Input
            id="club-user"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={errors.username ? "true" : undefined}
            aria-describedby={errors.username ? "club-user-error" : undefined}
            {...register("username")}
            className="mt-2 h-11 w-full"
          />
          {errors.username && (
            <p
              id="club-user-error"
              className="mt-1 text-sm text-[var(--feedback-error)]"
            >
              {errors.username.message}
            </p>
          )}
          <label className="mt-5 block text-sm" htmlFor="club-password">
            Password
          </label>
          <Input
            id="club-password"
            type="password"
            autoComplete="current-password"
            aria-invalid={errors.password ? "true" : undefined}
            aria-describedby={
              errors.password ? "club-password-error" : undefined
            }
            {...register("password")}
            className="mt-2 h-11 w-full"
          />
          {errors.password && (
            <p
              id="club-password-error"
              className="mt-1 text-sm text-[var(--feedback-error)]"
            >
              {errors.password.message}
            </p>
          )}
          {notice && (
            <p
              role="alert"
              className="mt-4 text-sm text-[var(--feedback-error)]"
            >
              {notice}
            </p>
          )}
          <Button type="submit" isLoading={busy} className="mt-7 h-11 w-full">
            Sign in
          </Button>
          <div className="mt-5 flex justify-between text-sm text-[var(--muted-foreground)]">
            <a
              className="underline underline-offset-4 focus-visible:outline-2"
              href="/club/recover"
            >
              Forgot password?
            </a>
            <a
              className="underline underline-offset-4 focus-visible:outline-2"
              href="/club/reset"
            >
              Reset password
            </a>
          </div>
        </form>
      </main>
    );

  const visibleEvents = events.filter((event) => {
    if (eventFilter === "all") return true;
    if (eventFilter === "current") return event.status !== "CANCELLED";
    return event.status === eventFilter;
  });

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-5 py-8 md:px-10">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-[var(--border)] pb-6">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            Club workspace
          </h1>
          <p className="mt-2 text-muted-foreground">
            Publish events and manage registration and attendance.
          </p>
        </div>
        <Link
          href="/club/events/new"
          className={cn(buttonVariants({ size: "lg" }), "min-h-11 gap-2")}
        >
          <Plus aria-hidden="true" /> Create event
        </Link>
      </header>
      {notice && (
        <p
          role="status"
          className="motion-confirm mt-4 rounded-lg border border-border bg-card px-4 py-3 text-sm"
        >
          {notice}
        </p>
      )}
      <dl
        className="mt-5 grid grid-cols-3 gap-3 rounded-xl border border-border bg-card px-4 py-4 sm:gap-5 sm:px-6"
        aria-label="Club activity"
      >
        <Metric
          icon={<CalendarDays />}
          label="All events"
          value={eventsLoading ? "—" : String(events.length)}
        />
        <Metric
          icon={<Users />}
          label="Registrations"
          value={
            eventsLoading
              ? "—"
              : String(
                  events.reduce((sum, event) => sum + event.registeredCount, 0),
                )
          }
        />
        <Metric
          icon={<ShieldCheck />}
          label="Paid events"
          value={
            eventsLoading
              ? "—"
              : String(events.filter((event) => event.isPaid).length)
          }
        />
      </dl>
      <Tabs.Root defaultValue="events" className="mt-6">
        <Tabs.List
          aria-label="Workspace sections"
          className="flex gap-4 border-b border-border"
        >
          <Tabs.Tab className={workspaceTab} value="events">
            Events
          </Tabs.Tab>
          <Tabs.Tab className={workspaceTab} value="profile">
            Public profile
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel
          value="events"
          keepMounted
          className="pt-5 focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold tracking-tight">
              Your events
            </h2>
            {events.length > 0 && (
              <label className="grid gap-1 text-xs text-muted-foreground">
                Event status
                <NativeSelect
                  value={eventFilter}
                  onChange={(event) => setEventFilter(event.target.value)}
                  className="[&>select]:h-10 [&>select]:bg-card"
                >
                  <NativeSelectOption value="current">
                    Published and draft
                  </NativeSelectOption>
                  <NativeSelectOption value="all">
                    All events
                  </NativeSelectOption>
                  <NativeSelectOption value="DRAFT">Drafts</NativeSelectOption>
                  <NativeSelectOption value="PUBLISHED">
                    Published
                  </NativeSelectOption>
                  <NativeSelectOption value="CANCELLED">
                    Cancelled
                  </NativeSelectOption>
                </NativeSelect>
              </label>
            )}
          </div>
          <p
            role="status"
            className="sr-only"
            aria-live="polite"
            aria-atomic="true"
          >
            {eventsLoading ? "Loading events…" : ""}
          </p>
          {eventsLoading ? (
            <div
              aria-hidden="true"
              className="mt-4 border-y border-[var(--border)] py-6 text-sm text-[var(--muted-foreground)]"
            >
              Loading events…
            </div>
          ) : eventsError ? (
            <div
              className="mt-4 flex flex-wrap items-center justify-between gap-4 border border-[var(--feedback-error)] bg-[var(--surface-panel)] p-5"
              role="alert"
            >
              <p className="text-sm">{eventsError}</p>
              <Button
                variant="outline"
                onClick={() => void loadEvents()}
                isLoading={eventsLoading}
              >
                Try again
              </Button>
            </div>
          ) : events.length === 0 ? (
            <div className="mt-4 border border-[var(--border)] bg-[var(--surface-panel)] p-7">
              <p className="text-lg">No events yet</p>
              <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--muted-foreground)]">
                Start with a draft, add your registration questions and publish
                when it is ready.
              </p>
              <Link
                href="/club/events/new"
                className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring motion-safe:transition-colors"
              >
                Open event editor <ArrowUpRight aria-hidden="true" size={16} />
              </Link>
            </div>
          ) : visibleEvents.length === 0 ? (
            <p
              role="status"
              className="mt-4 border-y border-border py-6 text-sm text-muted-foreground"
            >
              No events match this status.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--border)] border-y border-[var(--border)]">
              {visibleEvents.map((event) => (
                <li
                  key={event.id}
                  className="grid gap-4 py-5 sm:grid-cols-[1fr_auto] sm:items-center"
                >
                  <div className="min-w-0">
                    <h3 className="wrap-anywhere font-display text-xl font-semibold">
                      {event.title}
                    </h3>
                    <p className="mt-1 wrap-anywhere text-sm text-muted-foreground">
                      {eventDateLabel(event.startTime)} · {event.venueName} ·{" "}
                      {event.registeredCount} registered
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Badge variant="secondary" className="rounded-md">
                        {event.status === "DRAFT"
                          ? "Draft"
                          : event.status === "CANCELLED"
                            ? "Cancelled"
                            : event.registrationClosed
                              ? "Registration closed"
                              : "Published"}
                      </Badge>
                      {event.isPaid && (
                        <Badge variant="outline" className="rounded-md">
                          Paid entry
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={`/club/events/${event.id}`}
                      aria-label={`Manage ${event.title}`}
                      className={cn(
                        buttonVariants({ variant: "outline" }),
                        "min-h-11 px-3",
                      )}
                    >
                      Manage
                    </Link>
                    {event.status === "DRAFT" && (
                      <Button
                        size="sm"
                        className="min-h-11 px-3"
                        isLoading={activeAction === `club-publish:${event.id}`}
                        onClick={() => eventAction("club-publish", event.id)}
                      >
                        Publish
                      </Button>
                    )}
                    {event.status === "PUBLISHED" &&
                      !event.registrationClosed && (
                        <Button
                          size="sm"
                          className="min-h-11 px-3"
                          variant="outline"
                          isLoading={activeAction === `club-close:${event.id}`}
                          onClick={() => eventAction("club-close", event.id)}
                        >
                          Close registration
                        </Button>
                      )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Tabs.Panel>
        <Tabs.Panel
          value="profile"
          keepMounted
          className="focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          <ClubProfileEditor />
        </Tabs.Panel>
      </Tabs.Root>
    </main>
  );
}

function Metric({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 px-1 sm:px-3">
      <span
        aria-hidden="true"
        className="hidden text-muted-foreground md:block"
      >
        {icon}
      </span>
      <div>
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="mt-1 font-display text-2xl font-semibold tabular-nums">
          {value}
        </dd>
      </div>
    </div>
  );
}
