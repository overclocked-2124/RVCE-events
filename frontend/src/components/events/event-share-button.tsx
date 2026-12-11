"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";

export function EventShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      } catch {
        setCopied(false);
      }
    }
  }
  return (
    <button
      type="button"
      onClick={share}
      className="inline-flex min-h-11 items-center gap-2 border border-[var(--border-blush)] px-4 text-sm hover:border-[var(--border-blush-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-blush-strong)]"
      aria-live="polite"
    >
      {copied ? (
        <Check aria-hidden="true" className="size-4" />
      ) : (
        <Share2 aria-hidden="true" className="size-4" />
      )}{" "}
      {copied ? "Link copied" : "Share event"}
    </button>
  );
}
