"use client";

import { useEffect, useId, useState } from "react";
import { Check, Share2 } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";

/** Shares the current event or offers its URL when automatic sharing fails. */
export function EventShareButton({ title }: { title: string }) {
  const linkId = useId();
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [manualUrl, setManualUrl] = useState("");

  useEffect(() => {
    if (!copied) return;
    const timeout = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timeout);
  }, [copied]);

  async function share() {
    const url = window.location.href;
    setPending(true);
    setCopied(false);
    setManualUrl("");
    try {
      if (navigator.share) {
        try {
          await navigator.share({ title, url });
          return;
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") return;
        }
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setManualUrl(url);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-w-0">
      <Button
        type="button"
        variant="outline"
        isLoading={pending}
        onClick={share}
        className="min-h-11 w-full px-3"
      >
        {copied ? (
          <Check
            aria-hidden="true"
            className="size-4 text-[var(--feedback-success)]"
          />
        ) : (
          <Share2 aria-hidden="true" className="size-4" />
        )}
        {copied ? "Link copied" : "Share event"}
      </Button>
      <span className="sr-only" role="status">
        {copied ? "Event link copied." : ""}
      </span>
      {manualUrl && (
        <div className="motion-confirm mt-3">
          <label htmlFor={linkId} className="text-sm font-medium">
            Copy event link
          </label>
          <Input
            id={linkId}
            readOnly
            value={manualUrl}
            onFocus={(event) => event.target.select()}
            className="mt-1 min-h-11"
          />
        </div>
      )}
    </div>
  );
}
