import { getSession } from "@/src/bff/auth";
import { StudentFeedbackPage } from "@/src/components/feedback/student-feedback-page";

export default async function EventFeedbackRoute({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const [{ eventId }, session] = await Promise.all([params, getSession()]);
  if (!session) {
    const returnTo = `/my-tickets/feedback/${encodeURIComponent(eventId)}`;
    return (
      <main className="min-h-[70vh] bg-[var(--background)] text-[var(--foreground)]">
        <section className="mx-auto max-w-4xl px-4 py-16 sm:px-8 lg:px-12">
          <h1 className="font-display text-5xl">Event feedback</h1>
          <p className="mt-5 max-w-lg text-sm leading-6 text-[var(--muted-foreground)]">Sign in with your RVCE account to share feedback for an event you attended.</p>
          <a href={`/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`} className="mt-6 inline-flex min-h-12 items-center bg-primary px-5 font-medium text-primary-foreground">Sign in with RVCE</a>
        </section>
      </main>
    );
  }
  return <StudentFeedbackPage eventId={eventId} />;
}
