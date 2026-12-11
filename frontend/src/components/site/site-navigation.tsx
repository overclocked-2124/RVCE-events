"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/src/lib/utils";

export type NavigationLink = { href: string; label: string; section?: string };

/** Shows the active section immediately on public and workspace routes. */
export function SiteNavigation({
  links,
  currentPath,
}: {
  links: NavigationLink[];
  currentPath?: string;
}) {
  const pathname = usePathname();
  const path = currentPath ?? pathname ?? "/";
  return (
    <nav
      aria-label="Main navigation"
      className="col-span-2 row-start-2 flex min-w-0 flex-wrap gap-x-5 sm:ml-7 sm:gap-x-6"
    >
      {links.map(({ href, label, section = href }) => {
        const current =
          path === href
            ? "page"
            : path === section || path.startsWith(`${section}/`)
              ? "location"
              : undefined;
        return (
          <Link
            key={href}
            href={href}
            aria-current={current}
            className={cn(
              "relative inline-flex min-h-11 items-center whitespace-nowrap text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 motion-safe:transition-colors",
              current
                ? "text-primary after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary"
                : "text-muted-foreground hover:text-primary",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
