"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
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
import { Button } from "@/src/components/ui/button";
import { platformFetch } from "@/src/lib/platform-api";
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

/** Club workspace shell. API routes are intentionally centralized for contract alignment. */
export function ClubPortal({ initialView = "login" }: ClubPortalProps) {
  const [view, setView] = useState(initialView);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(initialView === "workspace");
  const [eventsError, setEventsError] = useState("");
  const [activeAction, setActiveAction] = useState("");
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
    if (view !== "workspace") return;
    void platformFetch<ClubEvent[]>("club-events")
      .then((loadedEvents) => setEvents(loadedEvents))
      .catch((error: unknown) =>
        setEventsError(
          error instanceof Error ? error.message : "Could not load club events.",
        ),
      )
      .finally(() => setEventsLoading(false));
  }, [view]);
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
      setEventsLoading(true);
      setView("workspace");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Sign in failed.");
    } finally {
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

  if (view === "login")
    return (
      <main className="mx-auto grid min-h-[78vh] w-full max-w-6xl items-center gap-12 px-5 py-12 md:grid-cols-[1fr_420px] md:px-10">
        <section className="max-w-xl">
          <p className="font-sans-editorial text-sm text-[var(--muted-foreground)]">
            CLUB WORKSPACE
          </p>
          <h1 className="mt-4 font-display text-5xl leading-[1.02] sm:text-7xl">
            Your events,
            <br />
            on campus.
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
          <input
            id="club-user"
            autoComplete="username"
            aria-invalid={errors.username ? "true" : undefined}
            aria-describedby={errors.username ? "club-user-error" : undefined}
            {...register("username")}
            className="mt-2 h-11 w-full rounded-md border border-[var(--border)] bg-transparent px-3 outline-none focus-visible:ring-2 focus-visible:ring-[var(--foreground)] motion-safe:transition-colors"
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
          <input
            id="club-password"
            type="password"
            autoComplete="current-password"
            aria-invalid={errors.password ? "true" : undefined}
            aria-describedby={errors.password ? "club-password-error" : undefined}
            {...register("password")}
            className="mt-2 h-11 w-full rounded-md border border-[var(--border)] bg-transparent px-3 outline-none focus-visible:ring-2 focus-visible:ring-[var(--foreground)] motion-safe:transition-colors"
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

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-5 py-8 md:px-10">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-[var(--border)] pb-6">
        <div>
          <p className="font-sans-editorial text-sm text-[var(--muted-foreground)]">
            CLUB WORKSPACE
          </p>
          <h1 className="mt-2 font-display text-5xl">Good afternoon</h1>
          <p className="mt-2 text-[var(--muted-foreground)]">
            Manage your events and the people coming to them.
          </p>
        </div>
        <Button
          onClick={() =>
            setNotice(
              "Event editor will be available when the platform contract is connected.",
            )
          }
        >
          <Plus /> Create event
        </Button>
      </header>
      {notice && (
        <p role="status" className="mt-4 text-sm">
          {notice}
        </p>
      )}
      <section
        className="mt-8 grid gap-5 border-y border-[var(--border)] py-5 sm:grid-cols-3"
        aria-label="Club activity"
      >
        <Metric
          icon={<CalendarDays />}
          label="Events"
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
      </section>
      <ClubProfileEditor />
      <section className="mt-10">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-3xl">Your events</h2>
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
              Open event editor <ArrowUpRight size={16} />
            </Link>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {events.map((event) => (
              <li
                key={event.id}
                className="grid gap-4 py-5 sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div>
                  <p className="font-display text-2xl">{event.title}</p>
                  <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                    {new Date(event.startTime).toLocaleString()} ·{" "}
                    {event.venueName} · {event.registeredCount} registered
                  </p>
                  <p className="mt-2 font-sans-editorial text-xs">
                    {event.status}
                    {event.registrationClosed ? " · REGISTRATION CLOSED" : ""}
                    {event.isPaid ? " · PAID" : " · FREE"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/club/events/${event.id}`}
                    className="inline-flex min-h-10 items-center rounded-md border border-[var(--border)] px-3 text-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-safe:transition-colors"
                  >
                    Manage
                  </Link>
                  {event.status === "DRAFT" && (
                    <Button
                      size="sm"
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
      </section>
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
    <div className="flex items-center gap-4 border-l-2 border-[var(--foreground)] pl-4 py-2">
      <span className="text-[var(--muted-foreground)]">{icon}</span>
      <div>
        <p className="font-sans-editorial text-xs text-[var(--muted-foreground)]">
          {label}
        </p>
        <p className="mt-1 text-2xl tabular-nums">{value}</p>
      </div>
    </div>
  );
}
