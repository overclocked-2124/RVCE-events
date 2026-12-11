import { redirect } from "next/navigation";
import { getSession } from "@/src/bff/auth";
import { platformCall } from "@/src/bff/clients/platform";
import { ScannerPortal, type ScannerSnapshot } from "@/src/components/scanner/scanner-portal";

export default async function ScannerPage() {
  const session = await getSession();
  if (session?.role === "scanner") {
    let initialSnapshot: ScannerSnapshot | null = null;
    try {
      initialSnapshot = await platformCall<ScannerSnapshot>("scanner-status", { presence: "all" });
    } catch {
      // The client can show a recoverable status error without losing the event session.
    }
    return <ScannerPortal initialSnapshot={initialSnapshot} />;
  }
  if (session) await redirect("/");
  return <ScannerPortal initialSnapshot={null} />;
}
