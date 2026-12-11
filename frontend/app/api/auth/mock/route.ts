import { NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  validateInstitutionalEmail,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  SessionUser,
} from "@/src/bff/auth";

import { safeReturnPath } from "@/src/bff/auth/return-path";

const MOCK_PROFILES: Record<string, SessionUser> = {
  student: {
    id: "mock-student-101",
    name: "Ananya Sharma",
    email: "ananya.cs23@rvce.edu.in",
    picture:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=128&h=128&fit=crop&crop=faces",
    hd: "rvce.edu.in",
    role: "student",
  },
  faculty: {
    id: "mock-faculty-202",
    name: "Dr. K. N. Subramanya",
    email: "principal@rvce.edu.in",
    picture:
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=128&h=128&fit=crop&crop=faces",
    hd: "rvce.edu.in",
    role: "faculty",
  },
  gmail: {
    id: "mock-external-303",
    name: "Test Personal User",
    email: "personal.user@gmail.com",
    hd: "gmail.com",
    role: "external",
  },
};

function localRedirect(location: string): NextResponse {
  return new NextResponse(null, {
    status: 307,
    headers: { Location: location },
  });
}

export async function GET(request: NextRequest) {
  // Mock endpoint is disabled in production
  if (process.env.NODE_ENV === "production") {
    return localRedirect("/auth/error?reason=oauth_failed");
  }

  const profileKey = request.nextUrl.searchParams.get("profile") || "student";
  const fixture =
    process.env.RVCE_TEST_FIXTURES === "true" &&
    /^load-[0-9]{1,4}$/.test(profileKey)
      ? {
          ...MOCK_PROFILES.student,
          id: profileKey,
          name: `Load Test ${profileKey.slice(5)}`,
          email: `${profileKey}@rvce.edu.in`,
        }
      : null;
  const mockUser =
    fixture ??
    (Object.hasOwn(MOCK_PROFILES, profileKey)
      ? MOCK_PROFILES[profileKey]
      : undefined);
  if (!mockUser)
    return NextResponse.json(
      { error: "Unknown development profile." },
      { status: 404 },
    );

  // Run through domain validation assertion
  const validation = validateInstitutionalEmail(mockUser.email, mockUser.hd);
  if (!validation.valid) {
    return localRedirect("/auth/error?reason=unauthorized_domain");
  }

  // Keep the cookie and continuation on the host that handled sign-in.
  const token = await createSessionToken(mockUser);
  const response = localRedirect(
    safeReturnPath(request.nextUrl.searchParams.get("returnTo")),
  );
  response.cookies.set(SESSION_COOKIE_NAME, token, SESSION_COOKIE_OPTIONS);

  return response;
}
