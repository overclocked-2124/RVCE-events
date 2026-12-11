import { test, expect } from "playwright/test";
import QRCode from "qrcode";
import {
  action,
  futureIso,
  roleSession,
  signInMockStudent,
} from "../fixtures/platform";

type Event = {
  id: string;
  slug: string;
  title: string;
  status: string;
  registeredCount: number;
  capacity: number;
};
type Ticket = {
  id: string;
  eventId: string;
  status: string;
  ticketCode?: string;
};
type Transcript = { hash: string; ledger: { totalPoints: number } };

const baseURL = process.env.RVCE_BASE_URL ?? "http://127.0.0.1:3208";
const clubUsername = process.env.RVCE_TEST_CLUB_USERNAME;
const clubPassword = process.env.RVCE_TEST_CLUB_PASSWORD;
const adminUsername = process.env.RVCE_TEST_ADMIN_USERNAME;
const adminPassword = process.env.RVCE_TEST_ADMIN_PASSWORD;
const scannerUsername = `pw-scanner-${process.pid}`;
const scannerPassword =
  process.env.RVCE_TEST_SCANNER_PASSWORD ?? "local-only-scanner-password";

test("club publish → dynamic registration → manual check-in, camera QR, points and PDF verification", async ({
  browser,
}) => {
  test.skip(
    !clubUsername || !clubPassword,
    "Set RVCE_TEST_CLUB_USERNAME and RVCE_TEST_CLUB_PASSWORD for local seeded club credentials.",
  );

  const club = await roleSession(browser, baseURL);
  const student = await roleSession(browser, baseURL);
  const scanner = await roleSession(browser, baseURL);
  let eventId: string | undefined;
  try {
    const clubPage = await club.context.newPage();
    await clubPage.goto("/club");
    await clubPage.getByLabel("Club username").fill(clubUsername!);
    await clubPage.getByLabel("Password").fill(clubPassword!);
    await clubPage.getByRole("button", { name: "Sign in" }).click();
    await expect(
      clubPage.getByRole("heading", { name: "Club workspace" }),
    ).toBeVisible();
    await expect(
      clubPage
        .getByRole("navigation", { name: "Main navigation" })
        .getByRole("link", { name: "Club workspace" }),
    ).toHaveAttribute("aria-current", "page");
    await expect(clubPage.getByLabel("Event status")).toBeVisible();
    const profileTab = clubPage.getByRole("tab", { name: "Public profile" });
    await clubPage.getByRole("tab", { name: "Events" }).press("ArrowRight");
    await expect(profileTab).toBeFocused();
    await profileTab.press("Enter");
    await expect(profileTab).toHaveAttribute("aria-selected", "true");
    await expect(
      clubPage.getByRole("heading", { name: "Public club page" }),
    ).toBeVisible();
    await clubPage.getByRole("link", { name: "Create event" }).click();
    await expect(
      clubPage.getByRole("heading", { name: "Create an event" }),
    ).toBeVisible();

    const startsAt = futureIso();
    const title = `Playwright local ${new Date().toISOString()}`;
    let event = await action<Event>(club.api, baseURL, "club-save", {
      title,
      description:
        "A repeatable local end-to-end event for platform verification.",
      category: "Workshop",
      tags: ["local-e2e"],
      venueName: "IEM Auditorium",
      startTime: startsAt,
      endTime: new Date(Date.parse(startsAt) + 60 * 60 * 1000).toISOString(),
      registrationDeadline: startsAt,
      capacity: 20,
      waitlistEnabled: false,
      isPaid: false,
      feeAmount: 0,
      aicteEligible: true,
      aictePoints: 3,
      aicteCategory: "Technical",
      attendanceRequired: true,
      scannerUsername,
      scannerPassword,
      formSchema: [
        {
          id: "pw-topic",
          label: "Workshop topic",
          type: "shortText",
          required: true,
        },
      ],
    });
    expect(event.id).toBeTruthy();
    eventId = event.id;
    event = await action<Event>(club.api, baseURL, "club-publish", {
      id: event.id,
    });
    expect(event.status).toBe("PUBLISHED");

    await signInMockStudent(student, baseURL);
    const studentUsn = "1RV23CS900";
    const profile = await action<{ id: string }>(
      student.api,
      baseURL,
      "profile-save",
      {
        usn: studentUsn,
        department: "CSE",
        graduationYear: 2027,
      },
    );
    expect(profile.id).toBeTruthy();

    const listing = await action<Event[]>(student.api, baseURL, "event-list");
    const published = listing.find((item) => item.id === event.id);
    expect(published?.status).toBe("PUBLISHED");
    const studentPage = await student.context.newPage();
    await studentPage.goto(`/events/${event.slug}/register`);
    await studentPage
      .getByLabel("Workshop topic")
      .fill("Accessible campus maps");
    await studentPage
      .getByRole("button", { name: "Confirm registration" })
      .click();
    await expect
      .poll(async () => {
        const tickets = await action<Ticket[]>(
          student.api,
          baseURL,
          "ticket-list",
        );
        return tickets.find((item) => item.eventId === event.id)?.status;
      })
      .toBe("CONFIRMED");
    const tickets = await action<Ticket[]>(student.api, baseURL, "ticket-list");
    const ticket = tickets.find((item) => item.eventId === event.id)!;
    expect(ticket.ticketCode).toBeTruthy();

    const scannerPage = await scanner.context.newPage();
    await scannerPage.goto("/scanner");
    await scannerPage.getByLabel("Event link name").fill(event.slug);
    await scannerPage.getByLabel("Scanner username").fill(scannerUsername);
    await scannerPage.getByLabel("Event password").fill(scannerPassword);
    await scannerPage
      .getByRole("button", { name: "Open event scanner" })
      .click();
    await expect(
      scannerPage.getByRole("heading", { name: title }),
    ).toBeVisible();

    const manualSearch = scannerPage.getByLabel("Search by name or USN");
    await manualSearch.fill(studentUsn);
    const attendee = scannerPage.getByRole("list", {
      name: "Matching attendees",
    });
    const checkInButton = attendee.getByRole("button", { name: "Check in" });
    await expect(checkInButton).toBeVisible();
    await checkInButton.click();
    await expect(
      scannerPage.getByRole("status").getByText("Checked in"),
    ).toBeVisible();

    const duplicate = await action<{
      status: string;
      checkedInBy: string;
      checkedInAt: string;
    }>(scanner.api, baseURL, "scanner-check-in", { registrationId: ticket.id });
    expect(duplicate.status).toBe("ALREADY_CHECKED_IN");
    expect(duplicate.checkedInBy).toBe(scannerUsername);
    const forbiddenAudit = await scanner.api.post(
      `${baseURL}/api/platform/admin-audit`,
      { data: {} },
    );
    expect(forbiddenAudit.status()).toBe(403);
    if (adminUsername && adminPassword) {
      const admin = await roleSession(browser, baseURL);
      try {
        await action(admin.api, baseURL, "admin-login", {
          username: adminUsername,
          password: adminPassword,
        });
        const audit = await action<Array<{ action: string; targetId: string }>>(
          admin.api,
          baseURL,
          "admin-audit",
        );
        const manualEntries = audit.filter(
          ({ action, targetId }) =>
            action === "ATTENDANCE_MANUAL_CHECK_IN" && targetId === ticket.id,
        );
        expect(manualEntries).toHaveLength(1);
        expect(manualEntries[0]).toMatchObject({
          actorId: event.id,
          createdAt: duplicate.checkedInAt,
          details: { scannerUsername, attendanceId: expect.any(String) },
        });
      } finally {
        await admin.context.close();
      }
    }
    await expect(attendee.getByText("Present", { exact: true })).toBeVisible();
    const cameraQr = await QRCode.toDataURL(ticket.ticketCode!, {
      width: 300,
      margin: 4,
    });
    await scannerPage.evaluate(async (source) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 400;
      const context = canvas.getContext("2d")!;
      function frame() {
        context.fillStyle = "white";
        context.fillRect(0, 0, 400, 400);
        context.drawImage(image, 50, 50, 300, 300);
        requestAnimationFrame(frame);
      }
      frame();
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
        configurable: true,
        value: () => Promise.resolve(canvas.captureStream(10)),
      });
    }, cameraQr);
    await scannerPage.getByRole("button", { name: "Start camera" }).click();
    await expect(
      scannerPage.getByText("Already checked in", { exact: true }),
    ).toBeVisible();
    await scannerPage.getByRole("button", { name: "Stop camera" }).click();
    const scannerForbidden = await scanner.api.post(
      `${baseURL}/api/platform/club-events`,
      {
        data: {},
        headers: { "content-type": "application/json" },
      },
    );
    expect(scannerForbidden.status()).toBe(403);

    const ledger = await action<{
      totalPoints: number;
      entries: Array<{ eventId: string; points: number }>;
    }>(student.api, baseURL, "ledger-me");
    expect(
      ledger.entries.some(
        (entry) => entry.eventId === event.id && entry.points === 3,
      ),
    ).toBe(true);
    expect(ledger.totalPoints).toBeGreaterThanOrEqual(3);

    const pdf = await student.api.post(`${baseURL}/api/transcript`);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toContain("application/pdf");
    const pdfBytes = await pdf.body();
    expect(pdfBytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    const snapshot = await action<Transcript>(
      student.api,
      baseURL,
      "transcript-create",
    );
    expect(snapshot.hash).toMatch(/^[a-f0-9]{64}$/i);
    const verify = await action<{
      hash: string;
      studentName: string;
      totalPoints: number;
    }>(student.api, baseURL, "transcript-verify", { hash: snapshot.hash });
    expect(verify.hash).toBe(snapshot.hash);
    expect(verify.totalPoints).toBeGreaterThanOrEqual(3);
    const publicVerification = await student.context.newPage();
    await publicVerification.goto(`/verify/transcript/${snapshot.hash}`);
    await expect(
      publicVerification.getByRole("heading", { name: "Transcript verified" }),
    ).toBeVisible();

    const unauthenticated = await roleSession(browser, baseURL);
    try {
      const protectedLedger = await unauthenticated.api.post(
        `${baseURL}/api/platform/ledger-me`,
        {
          data: {},
          headers: { "content-type": "application/json" },
        },
      );
      expect(protectedLedger.status()).toBe(401);
      const protectedPdf = await unauthenticated.api.post(
        `${baseURL}/api/transcript`,
      );
      expect(protectedPdf.status()).toBe(401);
    } finally {
      await unauthenticated.context.close();
    }
  } finally {
    if (eventId && clubUsername && clubPassword) {
      await action(club.api, baseURL, "club-cancel", {
        id: eventId,
        reason: "Automated local E2E cleanup.",
      }).catch(() => undefined);
    }
    await club.context.close();
    await student.context.close();
    await scanner.context.close();
  }
});

test("concurrent retries, waitlist promotion and capacity edits preserve seats", async ({
  browser,
}) => {
  const profiles = (
    process.env.RVCE_TEST_STUDENT_PROFILES ?? "load-1,load-2,load-3,load-4"
  )
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  test.skip(
    profiles.length < 2,
    "Configure at least two independent dev-only mock profiles.",
  );
  test.skip(
    !clubUsername || !clubPassword,
    "Set RVCE_TEST_CLUB_USERNAME and RVCE_TEST_CLUB_PASSWORD for local seeded club credentials.",
  );

  // Each configured profile key must resolve to a distinct institutional student in the dev-only mock endpoint.
  const sessions = await Promise.all(
    profiles.map(() => roleSession(browser, baseURL)),
  );
  const club = await roleSession(browser, baseURL);
  const newcomer = await roleSession(browser, baseURL);
  let eventId: string | undefined;
  try {
    const loggedIn = await club.api.post(`${baseURL}/api/platform/club-login`, {
      data: { username: clubUsername, password: clubPassword },
      headers: { "content-type": "application/json" },
    });
    expect(loggedIn.ok()).toBeTruthy();
    const at = futureIso();
    const editor = {
      title: `Capacity race ${Date.now()}`,
      description:
        "A local concurrency regression fixture with a single available seat.",
      category: "Workshop",
      tags: [],
      venueName: "Main Auditorium",
      startTime: at,
      endTime: new Date(Date.parse(at) + 3600000).toISOString(),
      registrationDeadline: at,
      capacity: 1,
      waitlistEnabled: true,
      isPaid: false,
      feeAmount: 0,
      aicteEligible: false,
      aictePoints: 0,
      attendanceRequired: false,
      formSchema: [],
    };
    let event = await action<Event>(club.api, baseURL, "club-save", editor);
    eventId = event.id;
    event = await action<Event>(club.api, baseURL, "club-publish", {
      id: event.id,
    });

    await Promise.all(
      sessions.map(async (session, index) => {
        await signInMockStudent(session, baseURL, profiles[index]);
      }),
    );
    const identities = await Promise.all(
      sessions.map((session) =>
        action<{ id: string; email: string }>(
          session.api,
          baseURL,
          "profile-get",
        ),
      ),
    );
    expect(new Set(identities.map((identity) => identity.id)).size).toBe(
      profiles.length,
    );
    expect(new Set(identities.map((identity) => identity.email)).size).toBe(
      profiles.length,
    );
    await Promise.all(
      sessions.map((session, index) =>
        action(session.api, baseURL, "profile-save", {
          usn: `1RV23CS${String(200 + index).padStart(3, "0")}`,
          department: "CSE",
          graduationYear: 2027,
        }),
      ),
    );
    const registrations = await Promise.all(
      sessions.map(async (session) => {
        const register = () =>
          action<Ticket>(session.api, baseURL, "ticket-register", {
            eventId: event.id,
            answers: {},
          });
        const [ticket, duplicate] = await Promise.all([register(), register()]);
        expect(duplicate).toEqual(ticket);
        return ticket;
      }),
    );
    expect(
      registrations.filter(({ status }) => status === "CONFIRMED"),
    ).toHaveLength(1);
    expect(
      registrations.filter(({ status }) => status === "WAITLISTED"),
    ).toHaveLength(profiles.length - 1);

    const winner = registrations.findIndex(
      ({ status }) => status === "CONFIRMED",
    );
    const original = registrations[winner];
    const winnerSession = sessions[winner];
    await action(winnerSession.api, baseURL, "ticket-cancel", {
      id: original.id,
    });
    const rebooked = await action<Ticket>(
      winnerSession.api,
      baseURL,
      "ticket-register",
      {
        eventId: event.id,
        answers: {},
      },
    );
    expect(rebooked).toMatchObject({
      id: original.id,
      status: "WAITLISTED",
      ticketCode: null,
    });

    const after = await action<Event>(club.api, baseURL, "club-event", {
      id: event.id,
    });
    expect(after.registeredCount).toBe(1);

    await action(club.api, baseURL, "club-save", {
      ...editor,
      id: event.id,
      capacity: 2,
    });
    await signInMockStudent(newcomer, baseURL, "load-92");
    await action(newcomer.api, baseURL, "profile-save", {
      usn: "1RV23CS392",
      department: "CSE",
      graduationYear: 2027,
    });
    const filled = await action<Ticket>(
      newcomer.api,
      baseURL,
      "ticket-register",
      {
        eventId: event.id,
        answers: {},
      },
    );
    expect(filled.status).toBe("CONFIRMED");
    const shrink = await club.api.post(`${baseURL}/api/platform/club-save`, {
      data: { ...editor, id: event.id, capacity: 1 },
    });
    expect(shrink.status()).toBe(409);
    const expanded = await action<Event>(club.api, baseURL, "club-event", {
      id: event.id,
    });
    expect(expanded).toMatchObject({ capacity: 2, registeredCount: 2 });
  } finally {
    if (eventId && clubUsername && clubPassword) {
      await action(club.api, baseURL, "club-cancel", {
        id: eventId,
        reason: "Automated local E2E cleanup.",
      }).catch(() => undefined);
    }
    await Promise.all(sessions.map((session) => session.context.close()));
    await newcomer.context.close();
    await club.context.close();
  }
});

test("a club can verify payment proof and only then issue an entry QR", async ({
  browser,
}) => {
  test.skip(
    !clubUsername || !clubPassword,
    "Set the local seeded club credentials.",
  );
  const club = await roleSession(browser, baseURL);
  const student = await roleSession(browser, baseURL);
  const visitor = await roleSession(browser, baseURL);
  let eventId: string | undefined;

  const image = Buffer.from(
    (await QRCode.toDataURL("local-payment-fixture", { width: 300 })).split(
      ",",
    )[1],
    "base64",
  );
  async function upload(session: typeof club, purpose: string) {
    const response = await session.api.post(`${baseURL}/api/assets`, {
      multipart: {
        purpose,
        file: {
          name: "local-fixture.png",
          mimeType: "image/png",
          buffer: image,
        },
      },
    });
    expect(response.status(), await response.text()).toBe(201);
    return ((await response.json()) as { url: string }).url;
  }

  try {
    await action(club.api, baseURL, "club-login", {
      username: clubUsername!,
      password: clubPassword!,
    });
    await signInMockStudent(student, baseURL);
    const qr = await upload(club, "upi");
    const proof = await upload(student, "payment");
    expect((await visitor.api.get(`${baseURL}${qr}`)).status()).toBe(404);

    const at = futureIso();
    const event = await action<Event>(club.api, baseURL, "club-save", {
      title: `Local paid workshop ${Date.now()}`,
      description:
        "This local fixture verifies access to payment proof and tickets.",
      category: "Workshop",
      venueName: "IEM Auditorium",
      tags: [],
      startTime: at,
      endTime: new Date(Date.parse(at) + 3_600_000).toISOString(),
      registrationDeadline: at,
      capacity: 10,
      waitlistEnabled: false,
      isPaid: true,
      feeAmount: 150,
      upiId: "fixture@example",
      upiQrImageUrl: qr,
      aicteEligible: false,
      aictePoints: 0,
      attendanceRequired: false,
      formSchema: [],
    });
    eventId = event.id;
    await action(club.api, baseURL, "club-publish", { id: event.id });
    expect((await visitor.api.get(`${baseURL}${qr}`)).ok()).toBe(true);
    expect((await visitor.api.get(`${baseURL}${proof}`)).status()).toBe(404);

    const registration = await action<Ticket & { paymentStatus: string }>(
      student.api,
      baseURL,
      "ticket-register",
      {
        eventId: event.id,
        answers: {},
        paymentScreenshotUrl: proof,
        utr: "LOCAL-RECEIPT",
      },
    );
    expect(registration.paymentStatus).toBe("PENDING_VERIFICATION");
    expect(registration.ticketCode).toBeNull();
    expect((await club.api.get(`${baseURL}${proof}`)).ok()).toBe(true);
    expect((await visitor.api.get(`${baseURL}${proof}`)).status()).toBe(404);

    const studentPage = await student.context.newPage();
    await studentPage.goto(`${baseURL}/my-tickets`);
    const ticketCard = studentPage
      .getByRole("article")
      .filter({ hasText: event.title });
    await expect(
      ticketCard.getByText("Payment under review", { exact: false }),
    ).toBeVisible();
    await expect(
      ticketCard.getByRole("link", { name: "Download QR" }),
    ).toHaveCount(0);

    const verified = await action<Ticket & { paymentStatus: string }>(
      club.api,
      baseURL,
      "club-payment",
      {
        id: registration.id,
        decision: "VERIFIED",
      },
    );
    expect(verified.paymentStatus).toBe("VERIFIED");
    expect(verified.ticketCode).toBeTruthy();
    const tickets = await action<Ticket[]>(student.api, baseURL, "ticket-list");
    expect(tickets.find(({ id }) => id === registration.id)?.ticketCode).toBe(
      verified.ticketCode,
    );

    await studentPage.reload();
    await expect(
      ticketCard.getByRole("link", { name: "Download QR" }),
    ).toBeVisible();
    const cancel = ticketCard.getByRole("button", {
      name: "Cancel registration",
    });
    await cancel.focus();
    await cancel.press("Enter");
    const confirm = studentPage.getByRole("alertdialog", {
      name: "Cancel registration?",
    });
    await expect(
      confirm.getByRole("button", { name: "Keep ticket" }),
    ).toBeFocused();
    await studentPage.keyboard.press("Escape");
    await expect(confirm).toBeHidden();
    await expect(cancel).toBeFocused();

    await cancel.click();
    await confirm.getByRole("button", { name: "Cancel registration" }).click();
    await expect(ticketCard.getByRole("status")).toHaveText("Cancelled");
    await expect(ticketCard.getByRole("status")).toBeFocused();
    await expect(
      ticketCard.getByRole("link", { name: "Download QR" }),
    ).toHaveCount(0);
  } finally {
    if (eventId)
      await action(club.api, baseURL, "club-cancel", {
        id: eventId,
        reason: "Automated local payment test cleanup.",
      });
    await Promise.all([
      club.context.close(),
      student.context.close(),
      visitor.context.close(),
    ]);
  }
});
