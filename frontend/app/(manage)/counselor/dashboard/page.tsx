import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getSession } from "@/src/bff/auth";
import { platformCall } from "@/src/bff/clients/platform";
import { CounselorDashboard } from "@/src/components/aicte/counselor-dashboard";
import type { CounselorStudent } from "@/src/components/aicte/aicte-types";
import { PlatformApiError } from "@/src/lib/platform-api";

export const metadata: Metadata = {
  title: "Proctee activity records | RVCE Events",
  description:
    "Review verified AICTE activity points for assigned RVCE students.",
};

export const dynamic = "force-dynamic";

export default async function CounselorDashboardPage() {
  const user = await getSession();
  if (!user) redirect("/api/auth/login?returnTo=%2Fcounselor%2Fdashboard");
  if (user.role !== "faculty") redirect("/");

  let students: CounselorStudent[] | null = null;
  let loadError: unknown;
  try {
    students = await platformCall<CounselorStudent[]>(
      "counselor-students",
      {},
      { user },
    );
  } catch (error) {
    loadError = error;
  }
  if (loadError || !students) {
    const message =
      loadError instanceof PlatformApiError && loadError.status < 500
        ? loadError.message
        : "The counselor roster is temporarily unavailable. Please try again.";
    return (
      <main className="min-h-screen bg-[var(--bg-cobalt)] px-4 py-12 text-[var(--text-blush)] sm:px-6">
        <section className="mx-auto max-w-6xl border-b border-[var(--border-blush)] pb-8">
          <p className="mb-3 text-sm text-[var(--text-blush-muted)]">
            Faculty counselor
          </p>
          <h1 className="font-aalto text-4xl">Proctee activity records</h1>
          <p
            role="alert"
            className="mt-5 max-w-xl text-sm leading-6 text-[var(--text-blush-muted)]"
          >
            {message}
          </p>
        </section>
      </main>
    );
  }
  return <CounselorDashboard initialStudents={students} />;
}
