import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { SessionUser } from "@/src/bff/auth";
import { platformCall } from "@/src/bff/clients/platform";
import { PlatformApiError, type AssetPurpose } from "@/src/lib/platform-api";

export const assetSizeLimit = 8 * 1024 * 1024;
const keyPattern =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const urlPrefix = "/api/assets/";
const uploadRoles: Record<AssetPurpose, string> = {
  cover: "club",
  upi: "club",
  payment: "student",
  attachment: "student",
};

interface AssetMetadata {
  ownerId: string;
  role: string;
  purpose: AssetPurpose;
  mime: "image/png" | "image/webp" | "application/pdf";
}

function storePath(key: string): string {
  if (!keyPattern.test(key))
    throw new PlatformApiError(404, "This file is unavailable.");
  if (!process.env.APP_ASSET_DIR && process.env.NODE_ENV === "production") {
    throw new PlatformApiError(503, "File storage is temporarily unavailable.");
  }
  return path.join(
    /* turbopackIgnore: true */ process.env.APP_ASSET_DIR ||
      path.resolve(".rvce-assets"),
    key,
  );
}

async function metadata(key: string): Promise<AssetMetadata> {
  try {
    return JSON.parse(
      await readFile(path.join(storePath(key), "meta.json"), "utf8"),
    ) as AssetMetadata;
  } catch (error) {
    if (error instanceof PlatformApiError) throw error;
    throw new PlatformApiError(404, "This file is unavailable.");
  }
}

function ownedBy(asset: AssetMetadata, user: SessionUser | null): boolean {
  return Boolean(user && asset.ownerId === user.id && asset.role === user.role);
}

/** Stores an image after decoding or a PDF attachment as a bounded opaque object. */
export async function uploadFile(
  file: File,
  purpose: string,
  user: SessionUser,
): Promise<string> {
  if (!Object.hasOwn(uploadRoles, purpose))
    throw new PlatformApiError(400, "Choose a supported file purpose.");
  const kind = purpose as AssetPurpose;
  if (user.role !== uploadRoles[kind])
    throw new PlatformApiError(
      403,
      "You do not have access to upload this file.",
    );
  if (!file.size || file.size > assetSizeLimit)
    throw new PlatformApiError(413, "Choose a file smaller than 8 MB.");

  let data = Buffer.from(await file.arrayBuffer());
  let mime: AssetMetadata["mime"];
  if (
    kind === "attachment" &&
    data.subarray(0, 5).toString("ascii") === "%PDF-"
  ) {
    mime = "application/pdf";
  } else {
    try {
      const image = sharp(data, {
        limitInputPixels: 24_000_000,
        failOn: "error",
      });
      const info = await image.metadata();
      if (
        !info.format ||
        !["jpeg", "png", "webp", "heif", "gif"].includes(info.format)
      ) {
        throw new Error("Unsupported image format.");
      }
      const output = image.rotate().resize({
        width: 1800,
        height: 1800,
        fit: "inside",
        withoutEnlargement: true,
      });
      if (kind === "upi") {
        data = await output.png({ compressionLevel: 9 }).toBuffer();
        mime = "image/png";
      } else {
        data = await output
          .webp({ quality: kind === "payment" ? 88 : 82 })
          .toBuffer();
        mime = "image/webp";
      }
    } catch {
      throw new PlatformApiError(
        400,
        kind === "attachment"
          ? "Choose a valid image or PDF."
          : "Choose a valid image.",
      );
    }
  }
  if (data.byteLength > assetSizeLimit)
    throw new PlatformApiError(413, "Choose a smaller image.");

  const key = randomUUID();
  const dir = storePath(key);
  await mkdir(path.dirname(dir), { recursive: true, mode: 0o700 });
  await mkdir(dir, { mode: 0o700 });
  try {
    const asset: AssetMetadata = {
      ownerId: user.id,
      role: user.role,
      purpose: kind,
      mime,
    };
    await writeFile(path.join(dir, "data"), data, { mode: 0o600, flag: "wx" });
    await writeFile(path.join(dir, "meta.json"), JSON.stringify(asset), {
      mode: 0o600,
      flag: "wx",
    });
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
  return urlPrefix + key;
}

/** Reads a file only for its uploader or an actor authorized through the platform. */
export async function downloadFile(
  key: string,
  user: SessionUser | null,
): Promise<Response> {
  const asset = await metadata(key);
  if (!ownedBy(asset, user)) {
    const { allowed } = await platformCall<{ allowed: boolean }>(
      "asset-access",
      { assetUrl: urlPrefix + key },
      { user },
    );
    if (!allowed) throw new PlatformApiError(404, "This file is unavailable.");
  }
  const data = await readFile(path.join(storePath(key), "data"));
  const disposition =
    asset.mime === "application/pdf"
      ? 'attachment; filename="attachment.pdf"'
      : "inline";
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": asset.mime,
      "Content-Length": String(data.byteLength),
      "Content-Disposition": disposition,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, no-store",
    },
  });
}

/** Validates authenticated ownership before a mutation can attach a file. */
export async function assertAssetReferences(
  action: string,
  input: Record<string, unknown>,
  user: SessionUser | null,
): Promise<void> {
  let references: Array<[unknown, AssetPurpose]> = [];
  if (action === "club-save") {
    references = [
      [input.coverImageUrl, "cover"],
      [input.upiQrImageUrl, "upi"],
    ];
  } else if (action === "ticket-register") {
    references = [[input.paymentScreenshotUrl, "payment"]];
    if (input.answers && typeof input.answers === "object") {
      for (const answer of Object.values(input.answers)) {
        if (typeof answer === "string" && answer.startsWith(urlPrefix))
          references.push([answer, "attachment"]);
      }
    }
  }
  await Promise.all(
    references.map(async ([url, purpose]) => {
      if (url == null || url === "") return;
      if (typeof url !== "string" || !url.startsWith(urlPrefix)) {
        throw new PlatformApiError(400, "Upload this file before saving.");
      }
      const asset = await metadata(url.slice(urlPrefix.length));
      if (asset.purpose !== purpose || !ownedBy(asset, user)) {
        throw new PlatformApiError(
          403,
          "You do not have access to attach this file.",
        );
      }
    }),
  );
}
