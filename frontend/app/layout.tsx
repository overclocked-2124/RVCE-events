import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import localFont from "next/font/local";
import Image from "next/image";
import Link from "next/link";
import { getSession } from "@/src/bff/auth";
import { buttonVariants } from "@/src/components/ui/button";
import { cn } from "@/src/lib/utils";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});
const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  display: "swap",
});
const aalto = localFont({
  src: "../public/fonts/aalto-display-personal-use.otf",
  variable: "--font-aalto-local",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "https://events.codingclubrvce.com",
  ),
  title: { default: "RVCE Events", template: "%s | RVCE Events" },
  description:
    "Find campus events, book your spot, and keep track of your AICTE activity points at RVCE.",
  icons: { icon: "/favicon.ico", apple: "/apple-icon.png" },
};

const studentLinks = [
  { href: "/events", label: "Events" },
  { href: "/my-tickets", label: "Tickets" },
  { href: "/profile/aicte", label: "AICTE points" },
];
const clubsLink = { href: "/clubs", label: "Clubs" };

const roleLinks: Record<string, typeof studentLinks> = {
  faculty: [
    { href: "/counselor/dashboard", label: "Counselor dashboard" },
    studentLinks[0],
    clubsLink,
  ],
  club: [
    { href: "/club/portal", label: "Club workspace" },
    studentLinks[0],
    clubsLink,
  ],
  admin: [
    { href: "/admin/portal", label: "Administration" },
    studentLinks[0],
    clubsLink,
  ],
  scanner: [{ href: "/scanner", label: "Event check-in" }],
};

const navLink =
  "inline-flex min-h-11 items-center whitespace-nowrap text-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2";

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await getSession();
  const links = roleLinks[session?.role ?? ""] ?? [
    studentLinks[0],
    clubsLink,
    ...studentLinks.slice(1),
  ];
  return (
    <html
      lang="en"
      className={cn(
        inter.variable,
        spaceGrotesk.variable,
        aalto.variable,
        "font-sans",
      )}
    >
      <body className="flex min-h-dvh flex-col bg-background text-foreground antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-5 focus:py-3 focus:text-primary-foreground"
        >
          Skip to content
        </a>
        <header className="border-b border-[var(--border-blush)]">
          <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto] items-center gap-x-4 px-4 pt-2 sm:flex sm:min-h-18 sm:px-8 sm:py-0 lg:px-12">
            <Link
              href="/"
              aria-label="RVCE Events home"
              className="inline-flex min-h-11 w-fit items-center gap-3 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <Image
                src="/logos/rvce_logo_blush.png"
                alt=""
                width={46}
                height={20}
                className="h-auto w-11"
                priority
              />
              <span className="font-[var(--font-space-grotesk)] text-base font-semibold tracking-tight">
                RVCE Events
              </span>
            </Link>
            <nav
              aria-label="Main navigation"
              className="col-span-2 row-start-2 flex flex-wrap items-center gap-x-5 sm:ml-6 sm:gap-x-7"
            >
              {links.map(({ href, label }) => (
                <Link key={href} href={href} className={navLink}>
                  {label}
                </Link>
              ))}
            </nav>
            <div className="col-start-2 row-start-1 justify-self-end sm:ml-auto">
              {session ? (
                <form action="/api/auth/logout" method="post">
                  <button
                    className={cn(
                      buttonVariants({ variant: "outline" }),
                      "min-h-10 px-3",
                    )}
                    type="submit"
                  >
                    Sign out
                  </button>
                </form>
              ) : (
                <a
                  href="/api/auth/login"
                  className={cn(
                    buttonVariants({ variant: "outline" }),
                    "min-h-10 px-3",
                  )}
                >
                  RVCE sign in
                </a>
              )}
            </div>
          </div>
        </header>
        <div className="flex-1" id="main-content" tabIndex={-1}>
          {children}
        </div>
        {session?.role !== "scanner" && (
          <footer className="border-t border-[var(--border-blush)]">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-4 py-5 text-sm sm:px-8 lg:px-12">
              <p className="flex items-center gap-3">
                <Image
                  src="/logos/coding_club_logo_blush.png"
                  alt=""
                  width={35}
                  height={25}
                  className="h-auto w-8"
                />
                Coding Club RVCE
              </p>
              <Link href="/events" className={navLink}>
                Campus events
              </Link>
            </div>
          </footer>
        )}
      </body>
    </html>
  );
}
