/** Restricts sign-in continuations to a relative path on this site. */
export function safeReturnPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f]/.test(value)) return "/events";
  try {
    const base = "https://event-console.invalid";
    const url = new URL(value, base);
    if (url.origin !== base || url.pathname.startsWith("/api/") || url.pathname.startsWith("//")) return "/events";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/events";
  }
}
