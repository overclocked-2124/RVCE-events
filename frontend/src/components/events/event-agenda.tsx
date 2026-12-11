import { eventDateLabel, eventTimeLabel } from "./platform-event";

export type AgendaSession = {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  venueName?: string | null;
  description?: string | null;
};

const dayKey = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dayHeading = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

export function EventAgenda({ sessions }: { sessions: AgendaSession[] }) {
  const days = new Map<string, AgendaSession[]>();
  [...sessions]
    .sort(
      (a, b) =>
        Date.parse(a.startTime) - Date.parse(b.startTime) ||
        a.title.localeCompare(b.title),
    )
    .forEach((session) => {
      const key = dayKey.format(new Date(session.startTime));
      const group = days.get(key);
      if (group) group.push(session);
      else days.set(key, [session]);
    });
  if (!days.size) return null;
  return (
    <section
      aria-labelledby="event-agenda-heading"
      className="border-t border-[var(--border-blush)] py-7"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2
          id="event-agenda-heading"
          className="font-aalto text-3xl sm:text-4xl"
        >
          Event agenda
        </h2>
        <p className="text-xs text-[var(--text-blush-muted)]">
          All times India Standard Time
        </p>
      </div>
      <div className="mt-5 space-y-7">
        {[...days.entries()].map(([key, items]) => (
          <section
            key={key}
            aria-label={dayHeading.format(new Date(items[0].startTime))}
          >
            <h3 className="border-b border-[var(--border-blush)] pb-2 font-[var(--font-space-grotesk)] text-sm">
              {dayHeading.format(new Date(items[0].startTime))}
            </h3>
            <ol className="mt-2">
              {items.map((session) => (
                <li
                  key={session.id}
                  className="grid gap-2 border-b border-[var(--border-blush)] py-4 sm:grid-cols-[9rem_minmax(0,1fr)]"
                >
                  <p className="font-[var(--font-space-grotesk)] text-sm tabular-nums">
                    <time dateTime={session.startTime}>
                      {eventTimeLabel(session.startTime)}
                    </time>
                    {" – "}
                    <time dateTime={session.endTime}>
                      {dayKey.format(new Date(session.endTime)) !== key &&
                        `${eventDateLabel(session.endTime)} `}
                      {eventTimeLabel(session.endTime)}
                    </time>
                  </p>
                  <div>
                    <h4 className="wrap-anywhere font-semibold">
                      {session.title}
                    </h4>
                    {session.venueName && (
                      <p className="mt-1 wrap-anywhere text-sm text-[var(--text-blush-muted)]">
                        {session.venueName}
                      </p>
                    )}
                    {session.description && (
                      <p className="mt-2 wrap-anywhere whitespace-pre-line text-sm leading-6 text-[var(--text-blush-muted)]">
                        {session.description}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </section>
  );
}
