import { getSession } from "@/src/bff/auth";
import { downloadFile } from "@/src/bff/assets";
import { platformErrorResponse } from "@/src/bff/request";

export async function GET(_request: Request, context: { params: Promise<{ key: string }> }) {
  try {
    const [{ key }, user] = await Promise.all([context.params, getSession()]);
    return await downloadFile(key, user);
  } catch (error) {
    return platformErrorResponse(error);
  }
}
