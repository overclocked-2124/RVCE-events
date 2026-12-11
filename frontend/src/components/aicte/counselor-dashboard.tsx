"use client";

import { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  Clock3,
  LoaderCircle,
  Search,
  Undo2,
} from "lucide-react";

import { Button } from "@/src/components/ui/button";
import { platformFetch } from "@/src/lib/platform-api";
import {
  clampProgress,
  formatAwardDate,
  type AicteLedgerSnapshot,
  type CounselorStudent,
} from "./aicte-types";

interface CounselorDashboardProps {
  initialStudents: CounselorStudent[];
}

export function CounselorDashboard({
  initialStudents,
}: CounselorDashboardProps) {
  const [students, setStudents] = useState(initialStudents);
  const [query, setQuery] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    null,
  );
  const [ledger, setLedger] = useState<AicteLedgerSnapshot | null>(null);
  const [loadingLedgerId, setLoadingLedgerId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filteredStudents = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return students;
    return students.filter(({ student }) =>
      [student.name, student.usn, student.department, student.email].some(
        (value) => value?.toLocaleLowerCase().includes(normalizedQuery),
      ),
    );
  }, [query, students]);

  async function openLedger(studentId: string) {
    if (selectedStudentId === studentId) {
      setSelectedStudentId(null);
      setLedger(null);
      setError(null);
      return;
    }

    setSelectedStudentId(studentId);
    setLedger(null);
    setLoadingLedgerId(studentId);
    setError(null);
    try {
      const result = await platformFetch<AicteLedgerSnapshot>(
        "counselor-ledger",
        { studentId },
      );
      setLedger(result);
    } catch {
      setError("Could not load this student’s activity record. Try again.");
    } finally {
      setLoadingLedgerId(null);
    }
  }

  async function toggleClearance(item: CounselorStudent) {
    setSavingId(item.student.id);
    setError(null);
    try {
      const updated = await platformFetch<AicteLedgerSnapshot>(
        "counselor-clear",
        {
          studentId: item.student.id,
          cleared: !item.cleared,
        },
      );
      setStudents((current) =>
        current.map((student) =>
          student.student.id === item.student.id
            ? {
                ...student,
                totalPoints: updated.totalPoints,
                targetPoints: updated.targetPoints,
                cleared: updated.cleared,
              }
            : student,
        ),
      );
      if (ledger?.student.id === item.student.id) setLedger(updated);
    } catch {
      setError(
        `Could not ${item.cleared ? "reverse" : "record"} clearance for ${item.student.name}. Try again.`,
      );
    } finally {
      setSavingId(null);
    }
  }

  return (
    <main className="min-h-screen bg-[var(--bg-cobalt)] text-[var(--text-blush)]">
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 lg:px-8 lg:pt-12">
        <header className="mb-8 border-b border-[var(--border-blush)] pb-8">
          <p className="mb-3 text-sm text-[var(--text-blush-muted)]">
            Faculty counselor
          </p>
          <h1 className="font-aalto text-4xl leading-none sm:text-5xl">
            Proctee activity records
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-[var(--text-blush-muted)]">
            Review verified activity points for your assigned students and
            record graduation clearance when their requirements are complete.
          </p>
        </header>

        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-aalto text-2xl">Assigned students</h2>
            <p className="mt-1 text-sm text-[var(--text-blush-muted)]">
              {filteredStudents.length} of {students.length}{" "}
              {students.length === 1 ? "student" : "students"}
            </p>
          </div>
          <label className="relative block w-full sm:max-w-sm">
            <span className="sr-only">Search assigned students</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-blush-muted)]"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name or USN"
              className="h-11 w-full rounded-md border border-[var(--border-blush-strong)] bg-[var(--surface-dark)] pl-10 pr-3 text-sm text-[var(--text-blush)] placeholder:text-[var(--text-blush-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-blush)]"
            />
          </label>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 border-l-2 border-red-300 bg-red-950/30 px-4 py-3 text-sm text-red-100"
          >
            {error}
          </div>
        )}

        {students.length === 0 ? (
          <div className="border-y border-[var(--border-blush)] py-10">
            <p className="font-medium">No students assigned</p>
            <p className="mt-2 max-w-lg text-sm text-[var(--text-blush-muted)]">
              Students assigned to your counselor account will appear here.
            </p>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="border-y border-[var(--border-blush)] py-10 text-sm text-[var(--text-blush-muted)]">
            No assigned students match “{query}”.
          </div>
        ) : (
          <div className="border-y border-[var(--border-blush)]">
            <div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(150px,1fr)_130px_180px] gap-4 border-b border-[var(--border-blush)] px-4 py-3 text-xs text-[var(--text-blush-muted)] md:grid">
              <span>Student</span>
              <span>Progress</span>
              <span>Clearance</span>
              <span className="text-right">Action</span>
            </div>
            {filteredStudents.map((item) => {
              const isSelected = selectedStudentId === item.student.id;
              const isLoading = loadingLedgerId === item.student.id;
              const isSaving = savingId === item.student.id;
              const canClear =
                item.cleared || item.totalPoints >= item.targetPoints;
              const progress = clampProgress(
                item.totalPoints,
                item.targetPoints,
              );
              return (
                <section
                  key={item.student.id}
                  className="border-b border-[var(--border-blush)] last:border-b-0"
                >
                  <div className="grid gap-4 px-4 py-5 md:grid-cols-[minmax(0,1.5fr)_minmax(150px,1fr)_130px_180px] md:items-center">
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {item.student.name}
                      </p>
                      <p className="mt-1 truncate text-xs text-[var(--text-blush-muted)]">
                        {[item.student.usn, item.student.department]
                          .filter(Boolean)
                          .join(" · ") || item.student.email}
                      </p>
                    </div>
                    <div>
                      <div className="mb-2 flex items-baseline justify-between text-xs">
                        <span className="font-[family-name:var(--font-space-grotesk)] tabular-nums">
                          {item.totalPoints} / {item.targetPoints} pts
                        </span>
                        <span className="text-[var(--text-blush-muted)]">
                          {progress}%
                        </span>
                      </div>
                      <div
                        className="h-1.5 overflow-hidden rounded-sm bg-[var(--surface-blush-subtle)]"
                        role="progressbar"
                        aria-label={`${item.student.name} AICTE points progress`}
                        aria-valuemin={0}
                        aria-valuemax={item.targetPoints}
                        aria-valuenow={Math.min(
                          item.totalPoints,
                          item.targetPoints,
                        )}
                      >
                        <div
                          className="h-full bg-[var(--text-blush)]"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      {item.cleared ? (
                        <Check
                          aria-hidden="true"
                          className="size-4 text-emerald-300"
                        />
                      ) : (
                        <Clock3
                          aria-hidden="true"
                          className="size-4 text-amber-300"
                        />
                      )}
                      <span>{item.cleared ? "Cleared" : "Pending"}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 md:justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-expanded={isSelected}
                        aria-controls={`ledger-${item.student.id}`}
                        onClick={() => void openLedger(item.student.id)}
                        className="text-[var(--text-blush)] hover:bg-[var(--surface-blush-subtle)]"
                      >
                        {isLoading ? (
                          <LoaderCircle
                            aria-hidden="true"
                            className="size-4 animate-spin"
                          />
                        ) : (
                          <ChevronDown
                            aria-hidden="true"
                            className={`size-4 transition-transform ${isSelected ? "rotate-180" : ""}`}
                          />
                        )}
                        {isSelected ? "Hide activity" : "View activity"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={item.cleared ? "outline" : "default"}
                        disabled={isSaving || !canClear}
                        title={
                          !canClear
                            ? "The student must reach the required point total before clearance."
                            : undefined
                        }
                        onClick={() => void toggleClearance(item)}
                        className="min-w-[104px]"
                      >
                        {isSaving ? (
                          <LoaderCircle
                            aria-hidden="true"
                            className="size-4 animate-spin"
                          />
                        ) : item.cleared ? (
                          <Undo2 aria-hidden="true" className="size-4" />
                        ) : (
                          <Check aria-hidden="true" className="size-4" />
                        )}
                        {item.cleared ? "Reverse" : "Clear student"}
                      </Button>
                    </div>
                  </div>
                  {isSelected && (
                    <div
                      id={`ledger-${item.student.id}`}
                      className="border-t border-[var(--border-blush)] bg-[color-mix(in_srgb,var(--surface-dark)_42%,transparent)] px-4 py-5 sm:px-6"
                    >
                      {isLoading ? (
                        <p
                          role="status"
                          className="text-sm text-[var(--text-blush-muted)]"
                        >
                          Loading activity record…
                        </p>
                      ) : ledger ? (
                        <>
                          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
                            <h3 className="font-aalto text-xl">
                              Verified activity
                            </h3>
                            <span className="text-xs text-[var(--text-blush-muted)]">
                              {ledger.entries.length}{" "}
                              {ledger.entries.length === 1
                                ? "record"
                                : "records"}
                            </span>
                          </div>
                          {ledger.entries.length ? (
                            <ul className="divide-y divide-[var(--border-blush)] border-y border-[var(--border-blush)]">
                              {ledger.entries.map((entry) => (
                                <li
                                  key={entry.id}
                                  className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center sm:gap-4"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-medium">
                                      {entry.eventTitle}
                                    </p>
                                    <p className="mt-1 text-xs text-[var(--text-blush-muted)]">
                                      {entry.clubName} · {entry.category}
                                    </p>
                                  </div>
                                  <div className="flex shrink-0 items-center justify-between gap-4 text-xs text-[var(--text-blush-muted)] sm:justify-end">
                                    <span>
                                      {formatAwardDate(entry.awardedAt)}
                                    </span>
                                    <span className="font-[family-name:var(--font-space-grotesk)] text-sm font-medium text-[var(--text-blush)]">
                                      +{entry.points} pts
                                    </span>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="border-y border-[var(--border-blush)] py-5 text-sm text-[var(--text-blush-muted)]">
                              No points have been awarded to this student yet.
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-sm text-[var(--text-blush-muted)]">
                          Activity record could not be loaded.
                        </p>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
        <p className="mt-4 text-xs leading-5 text-[var(--text-blush-muted)]">
          Clearance is available when the student reaches the required point
          total. Existing clearance can be reversed if a record needs
          correction; changes are saved to the student’s official record.
        </p>
      </div>
    </main>
  );
}

export type { CounselorDashboardProps };
