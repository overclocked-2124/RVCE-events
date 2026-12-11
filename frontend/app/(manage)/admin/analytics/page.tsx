import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/src/bff/auth";
import { platformCall } from "@/src/bff/clients/platform";
import {
  ComplianceDashboard,
  type ComplianceReport,
} from "@/src/components/admin/compliance-dashboard";
import { PlatformApiError } from "@/src/lib/platform-api";

export const metadata: Metadata = {
  title: "Institutional reporting",
  robots: { index: false },
};

export default async function InstitutionalReportingPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string | string[];
    through?: string | string[];
  }>;
}) {
  const [user, query] = await Promise.all([getSession(), searchParams]);
  if (user?.role !== "admin") redirect("/admin/login");

  const through = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [year, month] = through.split("-").map(Number);
  const period = {
    from:
      typeof query.from === "string"
        ? query.from
        : `${month >= 7 ? year : year - 1}-07-01`,
    through: typeof query.through === "string" ? query.through : through,
  };
  let report: ComplianceReport | null = null;
  let message: string | undefined;
  try {
    report = await platformCall<ComplianceReport>("admin-compliance", period, {
      user,
    });
  } catch (error) {
    if (error instanceof PlatformApiError && [401, 403].includes(error.status))
      redirect("/admin/login");
    message =
      error instanceof PlatformApiError && error.status === 400
        ? error.message
        : "The report could not be loaded. Run the report to try again.";
  }
  return (
    <ComplianceDashboard
      period={period}
      initialReport={report}
      initialError={message}
    />
  );
}
