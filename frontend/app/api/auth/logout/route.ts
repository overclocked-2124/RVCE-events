import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/src/bff/auth/session";
import { assertSameOrigin, platformErrorResponse } from "@/src/bff/request";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
  } catch (error) {
    return platformErrorResponse(error);
  }
  const isJson = request.headers.get("accept")?.includes("application/json");

  if (isJson) {
    const response = NextResponse.json({
      success: true,
      message: "Logged out successfully",
    });
    response.cookies.delete(SESSION_COOKIE_NAME);
    return response;
  }

  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: "/" },
  });
  response.cookies.delete(SESSION_COOKIE_NAME);
  return response;
}
