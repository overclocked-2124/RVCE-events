import Link from "next/link";
import { ArrowLeft, BadgeCheck, CircleAlert, FileCheck2 } from "lucide-react";

import type { PublicTranscriptVerification } from "./aicte-types";

export interface TranscriptVerificationProps {
  verification?: PublicTranscriptVerification;
  status: "verified" | "not_found" | "error";
}

export function TranscriptVerification({
  verification,
  status,
}: TranscriptVerificationProps) {
  const isVerified = status === "verified" && verification;

  return (
    <main className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 pb-12 pt-8 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="inline-flex w-fit items-center gap-2 text-sm text-[var(--muted-foreground)] underline-offset-4 hover:text-[var(--foreground)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
        >
          <ArrowLeft aria-hidden="true" className="size-4" /> RVCE Events
        </Link>
        <section aria-labelledby="verification-title" className="my-auto py-14">
          <div className="mb-7 flex size-14 items-center justify-center border border-[var(--border)] bg-[var(--surface-panel)]">
            {isVerified ? (
              <BadgeCheck
                aria-hidden="true"
                className="size-7 text-emerald-300"
              />
            ) : (
              <CircleAlert
                aria-hidden="true"
                className="size-7 text-amber-300"
              />
            )}
          </div>
          <p className="mb-3 text-sm text-[var(--muted-foreground)]">
            AICTE Activity Points Transcript
          </p>
          <h1
            id="verification-title"
            className="max-w-xl font-display text-4xl leading-none sm:text-5xl"
          >
            {isVerified
              ? "Transcript verified"
              : status === "not_found"
                ? "Transcript not found"
                : "Verification unavailable"}
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-6 text-[var(--muted-foreground)]">
            {isVerified
              ? "This verification code matches an official transcript snapshot issued by RVCE Events. The details below are the public verification record."
              : status === "not_found"
                ? "This verification code does not match an issued transcript. Check the QR code or link on the document."
                : "The verification service could not be reached. Try again in a moment."}
          </p>

          {isVerified ? (
            <dl className="mt-9 divide-y divide-[var(--border)] border-y border-[var(--border)]">
              <div className="grid gap-1 py-4 sm:grid-cols-[170px_1fr] sm:gap-4">
                <dt className="text-xs text-[var(--muted-foreground)]">
                  Student
                </dt>
                <dd className="text-sm font-medium">
                  {verification.studentName}
                </dd>
              </div>
              <div className="grid gap-1 py-4 sm:grid-cols-[170px_1fr] sm:gap-4">
                <dt className="text-xs text-[var(--muted-foreground)]">USN</dt>
                <dd className="text-sm font-medium">
                  {verification.maskedUsn}
                </dd>
              </div>
              <div className="grid gap-1 py-4 sm:grid-cols-[170px_1fr] sm:gap-4">
                <dt className="text-xs text-[var(--muted-foreground)]">
                  Verified activity points
                </dt>
                <dd className="font-[family-name:var(--font-space-grotesk)] text-sm font-medium tabular-nums">
                  {verification.totalPoints} / {verification.targetPoints}
                </dd>
              </div>
              <div className="grid gap-1 py-4 sm:grid-cols-[170px_1fr] sm:gap-4">
                <dt className="text-xs text-[var(--muted-foreground)]">
                  Transcript issued
                </dt>
                <dd className="text-sm">
                  {new Intl.DateTimeFormat("en-IN", {
                    dateStyle: "long",
                    timeZone: "Asia/Kolkata",
                  }).format(new Date(verification.issuedAt))}
                </dd>
              </div>
              <div className="grid gap-1 py-4 sm:grid-cols-[170px_1fr] sm:gap-4">
                <dt className="text-xs text-[var(--muted-foreground)]">
                  Verification hash
                </dt>
                <dd className="break-all font-mono text-xs leading-5 text-[var(--muted-foreground)]">
                  {verification.hash}
                </dd>
              </div>
            </dl>
          ) : (
            <div
              className="mt-8 flex items-start gap-3 border-l-2 border-amber-300 px-4 py-3 text-sm text-[var(--muted-foreground)]"
              role={status === "error" ? "alert" : "status"}
            >
              <FileCheck2
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
              />
              <p>
                {status === "not_found"
                  ? "No transcript was found for this hash."
                  : "Your transcript has not been changed. Please retry verification later."}
              </p>
            </div>
          )}

          <p className="mt-8 max-w-xl text-xs leading-5 text-[var(--muted-foreground)]">
            Only the student’s name, masked USN, point total and target, issue
            date, and verification hash are shown publicly. The itemized
            activity record remains private.
          </p>
        </section>
        <footer className="border-t border-[var(--border)] pt-4 text-xs text-[var(--muted-foreground)]">
          RVCE Events · Academic activity record verification
        </footer>
      </div>
    </main>
  );
}
