"use client";

import { use, useEffect, useState } from "react";
import { EventEditor } from "@/src/components/club/event-editor";
import { platformFetch } from "@/src/lib/platform-api";

type EventData = Parameters<typeof EventEditor>[0]["initialEvent"];
export default function EditEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [event, setEvent] = useState<EventData>();
  const [error, setError] = useState("");
  useEffect(() => {
    void platformFetch<NonNullable<EventData>>("club-event", { id })
      .then(setEvent)
      .catch((failure: unknown) =>
        setError(
          failure instanceof Error ? failure.message : "Could not load event.",
        ),
      );
  }, [id]);
  if (error)
    return (
      <main className="mx-auto max-w-4xl px-5 py-10">
        <p role="alert">{error}</p>
        <a href={`/club/events/${id}`} className="mt-4 inline-block underline">
          Return to event
        </a>
      </main>
    );
  if (!event)
    return (
      <main className="mx-auto max-w-4xl px-5 py-10" aria-live="polite">
        Loading event editor…
      </main>
    );
  return <EventEditor initialEvent={event} />;
}
