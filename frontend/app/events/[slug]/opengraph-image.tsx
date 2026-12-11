import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { platformCall } from "@/src/bff/clients/platform";
import {
  eventDateLabel,
  type PlatformEvent,
} from "@/src/components/events/platform-event";

export const runtime = "nodejs";
export const alt = "RVCE Events campus event";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function EventOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await platformCall<PlatformEvent>(
    "event-detail",
    { slug },
    { user: null },
  );
  const [logo, brand] = await Promise.all([
    readFile(path.join(process.cwd(), "public/logos/rvce_logo_white.png"))
      .then((buffer) => `data:image/png;base64,${buffer.toString("base64")}`)
      .catch(() => null),
    readFile(path.join(process.cwd(), "public/brand.css"), "utf8"),
  ]);
  // ImageResponse runs without the browser CSS cascade.
  const pine = brand.match(/--primary:\s*(#[0-9a-f]{6})/i)?.[1];
  const paper = brand.match(/--primary-foreground:\s*(#[0-9a-f]{6})/i)?.[1];
  const marker = brand.match(/--marker:\s*(#[0-9a-f]{6})/i)?.[1];
  if (!pine || !paper || !marker) throw new Error("The RVCE brand colors are missing.");
  const date = eventDateLabel(event.startTime, { dateStyle: "full" });
  const fee = event.isPaid ? `₹${event.feeAmount}` : "Free entry";

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: pine,
        color: paper,
        width: "100%",
        height: "100%",
        padding: 64,
      }}
    >
      <div
        style={{ display: "flex", alignItems: "center", gap: 24, fontSize: 26 }}
      >
        {logo && <img src={logo} alt="" width={106} height={46} />}
        <span>RVCE Events</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <span style={{ fontSize: 25 }}>{event.clubName}</span>
        <span
          style={{
            fontSize: event.title.length > 64 ? 51 : 72,
            fontWeight: 700,
            lineHeight: 1.05,
          }}
        >
          {event.title.length > 118
            ? `${event.title.slice(0, 115)}…`
            : event.title}
        </span>
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 40,
          borderTop: `2px solid ${marker}`,
          paddingTop: 24,
          fontSize: 27,
        }}
      >
        <span>
          {date} · {event.venueName}
        </span>
        <span style={{ whiteSpace: "nowrap", color: marker }}>{fee}</span>
      </div>
    </div>,
    size,
  );
}
