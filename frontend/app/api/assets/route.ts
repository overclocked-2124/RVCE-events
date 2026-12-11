import { getSession } from "@/src/bff/auth";
import { assetSizeLimit, uploadFile } from "@/src/bff/assets";
import { assertSameOrigin, platformErrorResponse, readLimitedBody } from "@/src/bff/request";
import { PlatformApiError } from "@/src/lib/platform-api";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await getSession();
    if (user?.role !== "club" && user?.role !== "student") throw new PlatformApiError(403, "Sign in to upload a file.");
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.startsWith("multipart/form-data;")) throw new PlatformApiError(415, "Send a file to upload.");
    const bytes = await readLimitedBody(request, assetSizeLimit + 64 * 1024);
    const form = await new Response(bytes, { headers: { "Content-Type": contentType } }).formData()
      .catch(() => { throw new PlatformApiError(400, "The file could not be read."); });
    const file = form.get("file");
    const purpose = form.get("purpose");
    if (!(file instanceof File) || typeof purpose !== "string") throw new PlatformApiError(400, "Choose a file to upload.");
    return Response.json({ url: await uploadFile(file, purpose, user) }, { status: 201 });
  } catch (error) {
    return platformErrorResponse(error);
  }
}
