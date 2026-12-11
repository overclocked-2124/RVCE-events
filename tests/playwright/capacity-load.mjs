import { performance } from "node:perf_hooks";
import assert from "node:assert/strict";

const base = process.env.RVCE_BASE_URL ?? "http://127.0.0.1:3208";
const fixtureBase = process.env.RVCE_FIXTURE_BASE_URL ?? base;
for (const origin of [base, fixtureBase]) {
  assert.ok(
    ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname),
    "Run the capacity load test only against a local disposable instance.",
  );
}

const username = process.env.RVCE_TEST_CLUB_USERNAME;
const password = process.env.RVCE_TEST_CLUB_PASSWORD;
assert.ok(username && password, "Set both local club credential variables.");
const requests = Number(process.env.RVCE_LOAD_REQUESTS ?? "500");
assert.ok(Number.isInteger(requests) && requests >= 2 && requests <= 500);
const capacity = Number(
  process.env.RVCE_LOAD_CAPACITY ?? Math.min(20, Math.floor(requests / 2)),
);
assert.ok(Number.isInteger(capacity) && capacity >= 1 && capacity <= requests);

function cookieFrom(response) {
  const header = response.headers
    .getSetCookie()
    .find((value) => value.startsWith("rvce_session="));
  assert.ok(header, "A development session cookie is required.");
  return header.split(";")[0];
}

async function action(name, input, cookie) {
  const response = await fetch(new URL(`/api/platform/${name}`, base), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cookie && { Cookie: cookie }),
    },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(35_000),
  });
  const output = await response.json();
  if (!response.ok)
    throw new Error(
      `${name} failed with HTTP ${response.status}: ${output.error}`,
    );
  return { output, response };
}

const login = await action("club-login", { username, password });
const organizer = cookieFrom(login.response);
const start = Date.now() + 7 * 86_400_000;
const event = await action(
  "club-save",
  {
    title: `Local capacity load ${new Date().toISOString()}`,
    description:
      "A disposable fixture for the campus registration capacity check.",
    category: "Workshop",
    venueName: "Main Auditorium",
    tags: [],
    startTime: new Date(start).toISOString(),
    endTime: new Date(start + 3_600_000).toISOString(),
    registrationDeadline: new Date(start).toISOString(),
    capacity,
    waitlistEnabled: true,
    isPaid: false,
    feeAmount: 0,
    aicteEligible: false,
    aictePoints: 0,
    attendanceRequired: false,
    formSchema: [],
  },
  organizer,
).then(({ output }) => output);

try {
  await action("club-publish", { id: event.id }, organizer);
  const participants = [];
  for (let offset = 0; offset < requests; offset += 25) {
    const batch = Array.from(
      { length: Math.min(25, requests - offset) },
      async (_, position) => {
        const index = offset + position;
        const response = await fetch(
          new URL(`/api/auth/mock?profile=load-${1000 + index}`, fixtureBase),
          {
            redirect: "manual",
            signal: AbortSignal.timeout(10_000),
          },
        );
        const session = cookieFrom(response);
        await action(
          "profile-save",
          {
            usn: `1RV23CS${400 + index}`,
            department: "Computer Science",
            graduationYear: new Date().getFullYear() + 1,
          },
          session,
        );
        return session;
      },
    );
    participants.push(...(await Promise.all(batch)));
  }

  const timing = [];
  const started = performance.now();
  const registrations = await Promise.all(
    participants.map(async (session) => {
      const sent = performance.now();
      const { output } = await action(
        "ticket-register",
        { eventId: event.id, answers: {} },
        session,
      );
      timing.push(performance.now() - sent);
      return output.status;
    }),
  );

  const totalMs = Math.round(performance.now() - started);
  const confirmed = registrations.filter(
    (value) => value === "CONFIRMED",
  ).length;
  const waitlisted = registrations.filter(
    (value) => value === "WAITLISTED",
  ).length;
  const after = await action("club-event", { id: event.id }, organizer).then(
    ({ output }) => output,
  );
  assert.equal(confirmed, capacity);
  assert.equal(waitlisted, requests - capacity);
  assert.equal(after.registeredCount, capacity);

  timing.sort((a, b) => a - b);
  console.log(
    JSON.stringify(
      {
        concurrentRequests: requests,
        capacity,
        confirmed,
        waitlisted,
        totalMs,
        p99Ms: Math.round(timing[Math.ceil(requests * 0.99) - 1]),
      },
      null,
      2,
    ),
  );
} finally {
  await action(
    "club-cancel",
    { id: event.id, reason: "Local load-test cleanup." },
    organizer,
  );
}
