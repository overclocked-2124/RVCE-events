import Link from "next/link";
import { buttonVariants } from "@/src/components/ui/button";

const messages: Record<string, { title: string; description: string }> = {
  unauthorized_domain: {
    title: "Use your RVCE account",
    description: "Sign in with your verified @rvce.edu.in Google Workspace account to register and see your tickets.",
  },
  access_denied: {
    title: "Sign-in was cancelled",
    description: "You can keep browsing campus events or try to sign in again.",
  },
  invalid_state: {
    title: "Start sign-in again",
    description: "Your sign-in request expired. Return to the RVCE sign-in page and select your college account.",
  },
  missing_config: {
    title: "Sign-in is unavailable",
    description: "The college sign-in service is still being configured. You can continue browsing campus events.",
  },
};

export default async function AuthErrorPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  const message = (reason && messages[reason]) || {
    title: "Couldn’t complete sign-in",
    description: "Try signing in again using your college Google account.",
  };
  return (
    <main className="mx-auto max-w-4xl px-4 py-16 sm:px-8 sm:py-24">
      <h1 className="max-w-2xl text-balance font-display text-5xl sm:text-7xl">{message.title}</h1>
      <p className="mt-5 max-w-xl leading-7 text-[var(--muted-foreground)]">{message.description}</p>
      <div className="mt-8 flex flex-wrap items-center gap-4">
        {reason !== "missing_config" && <a href="/api/auth/login" className={buttonVariants({ size: "hero" })}>Try RVCE sign-in</a>}
        <Link href="/events" className={buttonVariants({ size: "hero", variant: "outline" })}>Browse events</Link>
      </div>
    </main>
  );
}
