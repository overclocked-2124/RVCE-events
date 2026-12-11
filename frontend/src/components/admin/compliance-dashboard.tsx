"use client";

import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { platformFetch } from "@/src/lib/platform-api";

const periodSchema = z
  .object({
    from: z.iso.date({ error: "Enter a start date." }),
    through: z.iso.date({ error: "Enter an end date." }),
  })
  .refine(({ from, through }) => from <= through, {
    path: ["through"],
    message: "The end date must be on or after the start date.",
  });

export type ReportingPeriod = z.infer<typeof periodSchema>;

type Totals = {
  label: string;
  events: number;
  students: number;
  checkIns: number;
  awards: number;
  points: number;
};

export type ComplianceReport = ReportingPeriod & {
  campus: Totals;
  departments: Totals[];
  categories: Totals[];
};

const measures = [
  ["events", "Events"],
  ["students", "Students"],
  ["checkIns", "Check-ins"],
  ["awards", "AICTE awards"],
  ["points", "AICTE points"],
] as const;
const count = new Intl.NumberFormat("en-IN");
const date = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "UTC",
});

export function ComplianceDashboard({
  period,
  initialReport,
  initialError = "",
}: {
  period: ReportingPeriod;
  initialReport: ComplianceReport | null;
  initialError?: string;
}) {
  const [report, setReport] = useState(initialReport);
  const [error, setError] = useState(initialError);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ReportingPeriod>({
    resolver: zodResolver(periodSchema),
    defaultValues: period,
  });

  async function load(values: ReportingPeriod) {
    setError("");
    try {
      setReport(
        await platformFetch<ComplianceReport>("admin-compliance", values),
      );
      window.history.replaceState(null, "", `?${new URLSearchParams(values)}`);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Could not load the report. Try again.",
      );
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 md:px-10 md:py-12">
      <Link
        href="/admin/portal"
        className="inline-flex min-h-11 items-center gap-2 text-sm underline-offset-4 hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" /> Campus operations
      </Link>
      <h1 className="mt-5 text-balance font-aalto text-4xl sm:text-6xl">
        Institutional reporting
      </h1>
      <p className="mt-3 max-w-2xl text-pretty text-[var(--text-blush-muted)]">
        Verified campus attendance and AICTE awards for institutional and NAAC
        reporting.
      </p>

      <form
        className="mt-8 rounded-xl border border-border bg-[var(--surface-dark)] p-4 sm:p-6"
        onSubmit={handleSubmit(load)}
      >
        <div className="grid grid-cols-2 items-end gap-3 sm:flex sm:gap-4">
          <label className="min-w-0 sm:w-48">
            <span className="mb-2 block text-sm">From</span>
            <Input
              aria-invalid={!!errors.from || undefined}
              aria-describedby={errors.from ? "report-from-error" : undefined}
              type="date"
              className="h-11 [color-scheme:dark]"
              {...register("from")}
            />
          </label>
          <label className="min-w-0 sm:w-48">
            <span className="mb-2 block text-sm">Through</span>
            <Input
              aria-invalid={!!errors.through || undefined}
              aria-describedby={
                errors.through ? "report-through-error" : undefined
              }
              type="date"
              className="h-11 [color-scheme:dark]"
              {...register("through")}
            />
          </label>
          <Button
            type="submit"
            isLoading={isSubmitting}
            className="col-span-2 h-11 px-5"
          >
            {isSubmitting ? "Loading report…" : "Run report"}
          </Button>
        </div>
        <p className="mt-3 text-sm text-[var(--text-blush-muted)]">
          Both dates are inclusive and use India Standard Time.
        </p>
        {errors.from && (
          <p
            id="report-from-error"
            role="alert"
            className="mt-2 text-sm text-[var(--feedback-error)]"
          >
            {errors.from.message}
          </p>
        )}
        {errors.through && (
          <p
            id="report-through-error"
            role="alert"
            className="mt-2 text-sm text-[var(--feedback-error)]"
          >
            {errors.through.message}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm text-[var(--feedback-error)]">
            {error}
          </p>
        )}
      </form>

      {report && (
        <div aria-busy={isSubmitting} className="mt-9 space-y-9">
          <section aria-labelledby="report-total-heading">
            <div className="flex flex-wrap items-end justify-between gap-4 border-y border-border py-4">
              <div>
                <h2 id="report-total-heading" className="font-aalto text-3xl">
                  Campus totals
                </h2>
                <p
                  role="status"
                  className="mt-1 text-sm text-[var(--text-blush-muted)]"
                >
                  {date
                    .formatRange(
                      new Date(report.from),
                      new Date(report.through),
                    )
                    .replace(/\s+/g, " ")}{" "}
                  IST
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() => downloadReport(report)}
                className="h-11 gap-2 px-4"
                type="button"
              >
                <Download aria-hidden="true" /> Download CSV
              </Button>
            </div>
            <dl className="grid grid-cols-2 gap-x-5 gap-y-4 py-5 sm:grid-cols-5">
              {measures.map(([key, label]) => (
                <div key={key}>
                  <dt className="text-sm text-[var(--text-blush-muted)]">
                    {label}
                  </dt>
                  <dd className="mt-1 font-[family-name:var(--font-space-grotesk)] text-3xl tabular-nums">
                    {count.format(report.campus[key])}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="max-w-3xl text-sm text-[var(--text-blush-muted)]">
              Events and students are counted once per group. Each verified
              visit counts as one check-in.
            </p>
          </section>
          <Breakdown
            id="report-departments"
            title="Attendance by department"
            name="Department"
            rows={report.departments}
            empty="No check-ins were recorded for this period."
          />
          <Breakdown
            id="report-categories"
            title="Awards by AICTE category"
            name="Category"
            rows={report.categories}
            empty="No AICTE awards were recorded for this period."
          />
        </div>
      )}
    </main>
  );
}

function Breakdown({
  id,
  title,
  name,
  rows,
  empty,
}: {
  id: string;
  title: string;
  name: string;
  rows: Totals[];
  empty: string;
}) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="font-aalto text-3xl">
        {title}
      </h2>
      {rows.length === 0 ? (
        <p className="mt-3 border-y border-border py-4 text-[var(--text-blush-muted)]">
          {empty}
        </p>
      ) : (
        <div
          role="region"
          aria-labelledby={id}
          tabIndex={0}
          className="mt-3 overflow-x-auto rounded-sm border-y border-border focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <table className="w-full table-fixed text-xs sm:table-auto sm:text-sm">
            <thead className="bg-[var(--surface-blush-subtle)]">
              <tr>
                <th
                  scope="col"
                  className="w-[27%] wrap-anywhere px-1.5 py-3 text-left font-medium sm:w-auto sm:min-w-36 sm:px-4"
                >
                  {name}
                </th>
                {measures.map(([key, label]) => (
                  <th
                    key={key}
                    scope="col"
                    className="px-1.5 py-3 text-right font-medium sm:whitespace-nowrap sm:px-4"
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.label}>
                  <th
                    scope="row"
                    className="max-w-80 wrap-anywhere px-1.5 py-3 text-left font-normal sm:px-4"
                  >
                    {row.label}
                  </th>
                  {measures.map(([key]) => (
                    <td
                      key={key}
                      className="wrap-anywhere px-1.5 py-3 text-right font-[family-name:var(--font-space-grotesk)] tabular-nums sm:px-4"
                    >
                      {count.format(row[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function downloadReport(report: ComplianceReport) {
  const rows = [
    [
      "From (IST)",
      "Through (IST)",
      "Group",
      "Name",
      ...measures.map(([, label]) => label),
    ],
    ...(
      [
        ["Campus", [report.campus]],
        ["Department", report.departments],
        ["AICTE category", report.categories],
      ] as const
    ).flatMap(([group, entries]) =>
      entries.map((entry) => [
        report.from,
        report.through,
        group,
        entry.label,
        ...measures.map(([key]) => entry[key]),
      ]),
    ),
  ];
  const csv = rows
    .map((row) =>
      row
        .map((value) => {
          const text = String(value);
          const literal = /^\s*[=+@-]/.test(text) ? `'${text}` : text;
          return `"${literal.replaceAll('"', '""')}"`;
        })
        .join(","),
    )
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `rvce-activity-${report.from}-${report.through}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
