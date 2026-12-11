export class PlatformApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "PlatformApiError";
  }
}

async function readResponse<T>(response: Response): Promise<T> {
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const message = typeof result?.error === "string" ? result.error : "The request could not be completed.";
    throw new PlatformApiError(response.status, message);
  }
  return result as T;
}

/** Calls the same-origin console API for a platform action. */
export async function platformFetch<T>(action: string, input: object = {}): Promise<T> {
  return readResponse<T>(await fetch(`/api/platform/${encodeURIComponent(action)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(input),
    cache: "no-store",
  }));
}

export type AssetPurpose = "cover" | "upi" | "payment" | "attachment";

/** Uploads a file and returns the scoped URL to include in a platform action. */
export async function uploadAsset(file: File, purpose: AssetPurpose): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  form.append("purpose", purpose);
  const result = await readResponse<{ url: string }>(await fetch("/api/assets", { method: "POST", body: form }));
  return result.url;
}
