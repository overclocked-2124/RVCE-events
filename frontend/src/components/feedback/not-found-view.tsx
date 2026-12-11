import { ArrowRight, MapPinOff } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";

export interface NotFoundViewProps {
  homeHref?: string;
  exploreHref?: string;
  className?: string;
}

/** Offers a route back to campus events when a page is unavailable. */
export function NotFoundView({
  homeHref = "/",
  exploreHref = "/events",
  className,
}: NotFoundViewProps) {
  return (
    <main className={cn("mx-auto max-w-4xl px-4 py-16 sm:px-8 sm:py-24", className)}>
      <section className="max-w-xl">
        <div className="grid size-12 place-items-center rounded-xl bg-[var(--marker)] text-[var(--marker-foreground)]">
          <MapPinOff aria-hidden="true" className="size-6" />
        </div>
        <h1 className="mt-5 font-display text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
          Page not found
        </h1>
        <p className="mt-3 max-w-[46ch] text-base leading-7 text-muted-foreground">
          The link may have changed. Browse campus events to find the current listing.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button size="hero" render={<a href={exploreHref} />}>
            Browse events <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
          <Button size="hero" variant="outline" render={<a href={homeHref} />}>
            RVCE Events home
          </Button>
        </div>
      </section>
    </main>
  );
}
