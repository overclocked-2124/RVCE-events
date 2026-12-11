import { platformCall } from "@/src/bff/clients/platform";
import type { PlatformEvent } from "@/src/components/events/platform-event";

type RouteContext = { params: Promise<{ slug: string }> };

function escapeIcs(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function icsDate(value: string) {
  return new Date(value)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { slug } = await params;
  let event: PlatformEvent;
  try {
    event = await platformCall<PlatformEvent>("event-detail", { slug });
  } catch {
    return new Response("Event not found", { status: 404 });
  }

  const origin =
    process.env.NEXT_PUBLIC_APP_URL ?? "https://events.codingclubrvce.com";
  const content = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//RVCE Events//Campus event//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${escapeIcs(event.id)}@events.codingclubrvce.com`,
    `DTSTAMP:${icsDate(new Date().toISOString())}`,
    `DTSTART:${icsDate(event.startTime)}`,
    `DTEND:${icsDate(event.endTime)}`,
    `SUMMARY:${escapeIcs(event.title)}`,
    `DESCRIPTION:${escapeIcs(event.description)}`,
    `LOCATION:${escapeIcs(event.venueName)}`,
    `URL:${origin}/events/${encodeURIComponent(event.slug)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  return new Response(content, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${event.slug.replace(/[^a-z0-9-]/gi, "-")}.ics"`,
      "Cache-Control": "public, max-age=300, s-maxage=300",
    },
  });
}
