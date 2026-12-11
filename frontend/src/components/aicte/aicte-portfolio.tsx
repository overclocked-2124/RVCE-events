import Link from "next/link";
import { ArrowDownToLine, ArrowUpRight, Check, Clock3 } from "lucide-react";

import { Button } from "@/src/components/ui/button";
import {
  clampProgress,
  formatAwardDate,
  type AicteLedgerSnapshot,
} from "./aicte-types";

interface AictePortfolioProps {
  snapshot: AicteLedgerSnapshot;
}

export function AictePortfolio({ snapshot }: AictePortfolioProps) {
  const { student, totalPoints, targetPoints, entries } = snapshot;
  const progress = clampProgress(totalPoints, targetPoints);
  const remaining = Math.max(0, targetPoints - totalPoints);
  const breakdown = entries.reduce<Record<string, number>>((result, entry) => {
    result[entry.category] = (result[entry.category] ?? 0) + entry.points;
    return result;
  }, {});
  const categories = Object.entries(breakdown).sort((a, b) => b[1] - a[1]);

  return (
    <main className="min-h-screen bg-[var(--bg-cobalt)] text-[var(--text-blush)]">
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 lg:px-8 lg:pt-12">
        <header className="mb-9 flex flex-col gap-6 border-b border-[var(--border-blush)] pb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link
              href="/"
              className="text-sm text-[var(--text-blush-muted)] underline-offset-4 hover:text-[var(--text-blush)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-blush-strong)]"
            >
              RVCE Events
            </Link>
            <h1 className="mt-5 font-aalto text-4xl leading-none sm:text-5xl">
              Activity points
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--text-blush-muted)]">
              Your verified AICTE activity record, awarded after event
              attendance is confirmed.
            </p>
          </div>
          <form action="/api/transcript" method="post">
            <Button
              type="submit"
              variant="outline"
              size="lg"
              className="w-full border-[var(--border-blush-strong)] text-[var(--text-blush)] hover:bg-[var(--surface-blush-subtle)] sm:w-auto"
            >
              <ArrowDownToLine aria-hidden="true" /> Download transcript
            </Button>
          </form>
        </header>

        <section
          aria-labelledby="student-heading"
          className="mb-8 flex flex-col gap-1"
        >
          <h2 id="student-heading" className="text-xl font-semibold">
            {student.name}
          </h2>
          <p className="text-sm text-[var(--text-blush-muted)]">
            {[
              student.usn,
              student.department,
              student.graduationYear
                ? `Class of ${student.graduationYear}`
                : undefined,
            ]
              .filter(Boolean)
              .join(" · ") || student.email}
          </p>
        </section>

        <section
          aria-labelledby="progress-heading"
          className="mb-10 grid gap-7 border-y border-[var(--border-blush)] py-7 md:grid-cols-[minmax(0,1fr)_260px] md:items-center"
        >
          <div>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2
                  id="progress-heading"
                  className="text-sm font-medium text-[var(--text-blush-muted)]"
                >
                  Degree requirement progress
                </h2>
                <p className="mt-1 font-[family-name:var(--font-space-grotesk)] text-5xl font-medium tabular-nums tracking-tight sm:text-6xl">
                  {totalPoints}
                  <span className="ml-2 text-xl text-[var(--text-blush-muted)]">
                    / {targetPoints} points
                  </span>
                </p>
              </div>
              <p className="text-sm text-[var(--text-blush-muted)]">
                {remaining
                  ? `${remaining} points remaining`
                  : "Requirement reached"}
              </p>
            </div>
            <div
              className="h-2 overflow-hidden rounded-sm bg-[var(--surface-blush-subtle)]"
              role="progressbar"
              aria-label="AICTE points progress"
              aria-valuemin={0}
              aria-valuemax={targetPoints}
              aria-valuenow={Math.min(totalPoints, targetPoints)}
            >
              <div
                className="h-full bg-[var(--text-blush)] transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
          <div className="flex items-center gap-3 border-l-0 border-[var(--border-blush)] pt-2 md:border-l md:pl-6 md:pt-0">
            {snapshot.cleared ? (
              <Check
                aria-hidden="true"
                className="size-5 shrink-0 text-emerald-300"
              />
            ) : (
              <Clock3
                aria-hidden="true"
                className="size-5 shrink-0 text-amber-300"
              />
            )}
            <div>
              <p className="font-medium">
                {snapshot.cleared
                  ? "Counselor cleared"
                  : "Awaiting counselor clearance"}
              </p>
              <p className="mt-1 text-xs text-[var(--text-blush-muted)]">
                This status is recorded by your assigned counselor.
              </p>
            </div>
          </div>
        </section>

        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.4fr] lg:gap-14">
          <section aria-labelledby="breakdown-heading">
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <h2 id="breakdown-heading" className="font-aalto text-2xl">
                By activity category
              </h2>
              <span className="font-[family-name:var(--font-space-grotesk)] text-xs text-[var(--text-blush-muted)]">
                {categories.length}{" "}
                {categories.length === 1 ? "category" : "categories"}
              </span>
            </div>
            {categories.length ? (
              <ul className="divide-y divide-[var(--border-blush)] border-y border-[var(--border-blush)]">
                {categories.map(([category, points]) => (
                  <li
                    key={category}
                    className="flex items-center justify-between gap-4 py-4"
                  >
                    <span className="text-sm">{category}</span>
                    <span className="font-[family-name:var(--font-space-grotesk)] text-sm font-medium tabular-nums">
                      {points} pts
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="border-y border-[var(--border-blush)] py-6 text-sm text-[var(--text-blush-muted)]">
                Your category totals will appear when points are awarded.
              </p>
            )}
          </section>

          <section aria-labelledby="ledger-heading">
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <h2 id="ledger-heading" className="font-aalto text-2xl">
                Verified activity
              </h2>
              <span className="font-[family-name:var(--font-space-grotesk)] text-xs text-[var(--text-blush-muted)]">
                {entries.length} {entries.length === 1 ? "record" : "records"}
              </span>
            </div>
            {entries.length ? (
              <>
                <div className="hidden overflow-x-auto border-y border-[var(--border-blush)] sm:block">
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs text-[var(--text-blush-muted)]">
                      <tr>
                        <th scope="col" className="py-3 pr-4 font-medium">
                          Activity
                        </th>
                        <th scope="col" className="px-3 py-3 font-medium">
                          Date
                        </th>
                        <th scope="col" className="px-3 py-3 font-medium">
                          Category
                        </th>
                        <th
                          scope="col"
                          className="py-3 pl-3 text-right font-medium"
                        >
                          Points
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-blush)]">
                      {entries.map((entry) => (
                        <tr key={entry.id}>
                          <td className="py-4 pr-4">
                            <p className="font-medium">{entry.eventTitle}</p>
                            <p className="mt-1 text-xs text-[var(--text-blush-muted)]">
                              {entry.clubName}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 text-[var(--text-blush-muted)]">
                            {formatAwardDate(entry.awardedAt)}
                          </td>
                          <td className="px-3 py-4 text-[var(--text-blush-muted)]">
                            {entry.category}
                          </td>
                          <td className="py-4 pl-3 text-right font-[family-name:var(--font-space-grotesk)] font-medium tabular-nums">
                            +{entry.points}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="divide-y divide-[var(--border-blush)] border-y border-[var(--border-blush)] sm:hidden">
                  {entries.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-start justify-between gap-4 py-4"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {entry.eventTitle}
                        </p>
                        <p className="mt-1 text-xs text-[var(--text-blush-muted)]">
                          {entry.clubName} · {entry.category}
                        </p>
                        <p className="mt-1 text-xs text-[var(--text-blush-muted)]">
                          {formatAwardDate(entry.awardedAt)}
                        </p>
                      </div>
                      <span className="shrink-0 font-[family-name:var(--font-space-grotesk)] text-sm font-medium tabular-nums">
                        +{entry.points}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <div className="border-y border-[var(--border-blush)] py-8 text-center">
                <p className="text-sm font-medium">No points awarded yet</p>
                <p className="mt-2 text-sm text-[var(--text-blush-muted)]">
                  Attend an AICTE eligible event and check in to start your
                  record.
                </p>
                <Link
                  href="/events"
                  className="mt-4 inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-blush-strong)]"
                >
                  Browse events{" "}
                  <ArrowUpRight aria-hidden="true" className="size-4" />
                </Link>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

export type { AictePortfolioProps };
