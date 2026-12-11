import { readFile } from "node:fs/promises";
import { expect, test, type Page, type TestInfo } from "playwright/test";
import { action, roleSession, signInMockStudent } from "../fixtures/platform";

const baseURL = process.env.RVCE_BASE_URL ?? "http://127.0.0.1:3208";
const clubUsername = process.env.RVCE_TEST_CLUB_USERNAME;
const clubPassword = process.env.RVCE_TEST_CLUB_PASSWORD;
const adminUsername = process.env.RVCE_TEST_ADMIN_USERNAME;
const adminPassword = process.env.RVCE_TEST_ADMIN_PASSWORD;

type Event = { id: string; slug: string; agenda: { id: string }[] };
type Counts = {
  events: number;
  students: number;
  checkIns: number;
  awards: number;
  points: number;
};
type Compliance = {
  campus: Counts;
  departments: (Counts & { label: string })[];
};

async function capture(page: Page, name: string, info: TestInfo) {
  if (process.env.RVCE_CAPTURE_UI !== "true") return;
  const original = page.viewportSize();
  for (const width of [390, 768, 1440, 1920]) {
    await page.setViewportSize({ width, height: 940 });
    await page.screenshot({
      path: info.outputPath(`${name}-${width}.png`),
      fullPage: true,
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  if (original) await page.setViewportSize(original);
}

test("published agendas, club directory, post-event feedback and institutional reporting", async ({
  browser,
}, testInfo) => {
  test.skip(
    !clubUsername || !clubPassword || !adminUsername || !adminPassword,
    "Set the local club and admin fixture credentials.",
  );
  const [club, student, admin, scanner, visitor] = await Promise.all(
    Array.from({ length: 5 }, () => roleSession(browser, baseURL)),
  );
  let eventId: string | undefined;
  try {
    await Promise.all([
      action(club.api, baseURL, "club-login", {
        username: clubUsername,
        password: clubPassword,
      }),
      action(admin.api, baseURL, "admin-login", {
        username: adminUsername,
        password: adminPassword,
      }),
      signInMockStudent(student, baseURL, "load-19"),
    ]);
    const namedDay = new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: "Asia/Kolkata",
    }).format(new Date());
    const dateRange = { from: namedDay, through: namedDay };
    const before = await action<Compliance>(
      admin.api,
      baseURL,
      "admin-compliance",
      dateRange,
    );
    const dateAfter = (hours: number) =>
      new Date(Date.now() + hours * 3_600_000).toISOString();
    const editor = {
      title: `Campus map workshop ${new Date().toISOString()}`,
      description:
        "A local two-day workshop for verifying agenda and attendance flows.",
      category: "Workshop",
      venueName: "Main Auditorium",
      tags: [],
      startTime: dateAfter(24),
      endTime: dateAfter(54),
      registrationDeadline: dateAfter(23),
      capacity: 20,
      waitlistEnabled: true,
      isPaid: false,
      feeAmount: 0,
      aicteEligible: true,
      aictePoints: 3,
      aicteCategory: "Technical",
      attendanceRequired: true,
      scannerUsername: `campus-map-${process.pid}`,
      scannerPassword: "local-workshop-scanner",
      formSchema: [],
      agenda: [
        {
          id: "practice",
          title: "Map drawing practice",
          startTime: dateAfter(48),
          endTime: dateAfter(49),
        },
        {
          id: "briefing",
          title: "Mapping briefing",
          startTime: dateAfter(25),
          endTime: dateAfter(26),
          venueName: "Main Auditorium",
        },
      ],
    };
    const event = await action<Event>(club.api, baseURL, "club-save", editor);
    eventId = event.id;
    const clubProfile = await action<{ slug: string; name: string }>(
      club.api,
      baseURL,
      "club-profile-get",
    );
    const publicClubs = await action<{ slug: string; name: string }[]>(
      visitor.api,
      baseURL,
      "club-public-list",
    );
    expect(
      publicClubs.find(({ slug }) => slug === clubProfile.slug),
    ).toMatchObject({ name: clubProfile.name });
    expect(JSON.stringify(publicClubs)).not.toContain("recoveryEmail");
    const draftMicrosite = await action<{ events: { slug: string }[] }>(
      visitor.api,
      baseURL,
      "club-public-detail",
      { slug: clubProfile.slug },
    );
    expect(draftMicrosite.events.some(({ slug }) => slug === event.slug)).toBe(
      false,
    );

    await action(club.api, baseURL, "club-publish", { id: event.id });
    const publicPage = await visitor.context.newPage();
    await publicPage.goto("/events");
    const filters = publicPage.getByRole("button", {
      name: "Filters",
      exact: true,
    });
    await expect(filters).toHaveAttribute("aria-expanded", "false");
    await capture(publicPage, "catalog", testInfo);
    await filters.press("Enter");
    const date = new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: "Asia/Kolkata",
    }).format(new Date(editor.endTime));
    await publicPage.getByLabel("Date", { exact: true }).fill(date);
    await expect(publicPage).toHaveURL(new RegExp(`date=${date}`));
    await expect(
      publicPage.getByRole("link", { name: new RegExp(editor.title) }),
    ).toBeVisible();
    await capture(publicPage, "catalog-filters-open", testInfo);
    await publicPage.reload();
    const removeDateFilter = publicPage.getByRole("button", {
      name: /^Remove .* filter$/,
    });
    await expect(removeDateFilter).toBeVisible();
    await removeDateFilter.press("Enter");
    await expect(filters).toBeFocused();
    await expect(publicPage).toHaveURL(/\/events$/);

    await publicPage.goto(`/events/${event.slug}`);
    await expect(
      publicPage.getByRole("heading", { name: "Mapping briefing" }),
    ).toBeVisible();
    await expect(
      publicPage.getByRole("heading", { name: "Map drawing practice" }),
    ).toBeVisible();
    await capture(publicPage, "public-agenda", testInfo);
    await publicPage.getByRole("link", { name: clubProfile.name }).click();
    await expect(publicPage).toHaveURL(
      new RegExp(`/clubs/${clubProfile.slug}$`),
    );
    await expect(
      publicPage.getByRole("link", { name: new RegExp(editor.title) }),
    ).toBeVisible();
    await capture(publicPage, "club-microsite", testInfo);

    const editorPage = await club.context.newPage();
    await editorPage.goto(`/club/events/${eventId}/edit`);
    const agenda = editorPage.getByRole("region", { name: "Event agenda" });
    await expect(agenda.getByLabel("Session title").first()).toHaveValue(
      "Map drawing practice",
    );
    await agenda
      .getByLabel("Session title")
      .first()
      .fill("Campus map field exercise");
    await editorPage.getByRole("button", { name: "Save changes" }).click();
    await expect(editorPage).toHaveURL(new RegExp(`/club/events/${eventId}$`));

    const locked = await student.api.post(
      `${baseURL}/api/platform/admin-compliance`,
      { data: dateRange },
    );
    expect(locked.status()).toBe(403);
    const department = "Campus Maps Test";
    await action(student.api, baseURL, "profile-save", {
      usn: "1RV23CS919",
      department,
      graduationYear: 2027,
    });
    const ticket = await action<{ id: string }>(
      student.api,
      baseURL,
      "ticket-register",
      { eventId, answers: {} },
    );
    const beforeEvent = await action<{ canSubmit: boolean }>(
      student.api,
      baseURL,
      "feedback-status",
      { eventId },
    );
    expect(beforeEvent.canSubmit).toBe(false);
    await action(scanner.api, baseURL, "scanner-login", {
      eventSlug: event.slug,
      username: editor.scannerUsername,
      password: editor.scannerPassword,
    });
    await action(scanner.api, baseURL, "scanner-check-in", {
      registrationId: ticket.id,
    });

    const earlier = await action<Event>(club.api, baseURL, "club-save", {
      ...editor,
      id: event.id,
      startTime: dateAfter(-54),
      endTime: dateAfter(-22),
      registrationDeadline: dateAfter(-55),
      agenda: [
        {
          ...editor.agenda[0],
          startTime: dateAfter(-25),
          endTime: dateAfter(-24),
        },
        {
          ...editor.agenda[1],
          startTime: dateAfter(-53),
          endTime: dateAfter(-52),
        },
      ],
    });
    expect(earlier.agenda.map(({ id }) => id).sort()).toEqual([
      "briefing",
      "practice",
    ]);

    const feedback = await student.context.newPage();
    await feedback.goto("/my-tickets");
    const pastEvents = feedback.getByRole("region", { name: "Past events" });
    const pastTicket = pastEvents
      .getByRole("article")
      .filter({ hasText: editor.title });
    await expect(
      pastTicket.getByText("Attended", { exact: true }),
    ).toBeVisible();
    await expect(
      pastTicket.getByRole("link", { name: "Download QR" }),
    ).toHaveCount(0);
    await pastTicket
      .getByRole("link", { name: "Share event feedback" })
      .click();
    await expect(
      feedback.getByRole("button", { name: "4 stars" }),
    ).toBeVisible();
    await capture(feedback, "student-feedback", testInfo);
    await feedback.getByRole("button", { name: "4 stars" }).click();
    await feedback
      .getByRole("textbox", { name: /What stood out/ })
      .fill("The field exercise helped.");
    await feedback.getByRole("button", { name: "Send feedback" }).click();
    await expect(
      feedback.getByRole("heading", { name: "Feedback received" }),
    ).toBeVisible();
    await expect(
      feedback.getByText("You rated this event 4 out of 5."),
    ).toBeVisible();
    const duplicate = await student.api.post(
      `${baseURL}/api/platform/feedback-submit`,
      { data: { eventId, rating: 5 } },
    );
    expect(duplicate.status()).toBe(409);

    const clubPage = await club.context.newPage();
    await clubPage.goto(`/club/events/${eventId}`);
    await expect(
      clubPage.getByText("The field exercise helped."),
    ).toBeVisible();
    const after = await action<Compliance>(
      admin.api,
      baseURL,
      "admin-compliance",
      dateRange,
    );
    const previous = before.departments.find(
      ({ label }) => label === department,
    );
    expect(
      after.departments.find(({ label }) => label === department),
    ).toMatchObject({
      events: (previous?.events ?? 0) + 1,
      checkIns: (previous?.checkIns ?? 0) + 1,
      awards: (previous?.awards ?? 0) + 1,
      points: (previous?.points ?? 0) + 3,
    });

    const analytics = await admin.context.newPage();
    const runtimeErrors: string[] = [];
    analytics.on("pageerror", (error) => runtimeErrors.push(error.message));
    await analytics.goto("/admin/analytics");
    await expect(
      analytics.getByRole("heading", { name: "Institutional reporting" }),
    ).toBeVisible();
    await capture(analytics, "institutional-report", testInfo);
    await analytics.getByLabel("From", { exact: true }).fill(namedDay);
    await analytics.getByLabel("Through", { exact: true }).fill(namedDay);
    await Promise.all([
      analytics.waitForResponse(
        (response) =>
          response.url().endsWith("/admin-compliance") && response.ok(),
      ),
      analytics.getByRole("button", { name: "Run report" }).click(),
    ]);
    const downloaded = analytics.waitForEvent("download");
    await analytics.getByRole("button", { name: "Download CSV" }).click();
    const file = await downloaded;
    expect(file.suggestedFilename()).toBe(
      `rvce-activity-${namedDay}-${namedDay}.csv`,
    );
    const csv = await readFile((await file.path())!, "utf8");
    expect(csv).toContain('"AICTE points"');
    expect(csv).toContain(`"Department","${department}"`);
    expect(csv).not.toContain("rvce.edu.in");
    await analytics.reload();
    await expect(analytics.getByLabel("From", { exact: true })).toHaveValue(
      namedDay,
    );
    expect(runtimeErrors).toEqual([]);
  } finally {
    if (eventId) {
      await action(club.api, baseURL, "club-cancel", {
        id: eventId,
        reason: "Automated local Phase 3 test cleanup.",
      }).catch(() => undefined);
    }
    await Promise.all(
      [club, student, admin, scanner, visitor].map(({ context }) =>
        context.close(),
      ),
    );
  }
});
