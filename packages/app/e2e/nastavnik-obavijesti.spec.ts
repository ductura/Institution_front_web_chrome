// NF-N-OBAV-WEB: the teacher's bell shows the three new lines (submission, revision, mentorship request), each leads to its
// page, an unknown kind is no error, the settings switch the kinds on the server, and axe finds nothing. Invented data only;
// the server is faked per test with page.route.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { BLOCKING, WCAG_TAGS } from "./a11y/check";

const ASSIGNMENT = "a5000000-0000-4000-8000-000000000001";
const STUDENT = "b6000000-0000-4000-8000-000000000002";
const now = new Date().toISOString().replace(/\.\d+Z$/, ".000Z");
const line = (n: number, kind: string, targetId = ASSIGNMENT) => ({
  id: `00000000-0000-4000-8000-00000000400${n}`, kind, targetId, studentId: STUDENT, createdAt: now, readAt: null, archivedAt: null, snoozedUntil: null,
});

async function teacherSession(page: Page, notifications: unknown[], workStatus = 200) {
  const writes: string[] = [];
  let muted: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET" && request.url().includes("/api/v1/")) writes.push(`${request.method()} ${new URL(request.url()).pathname} ${request.postData() ?? ""}`);
  });
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: { roles: ["teacher"], institution: { slug: "izmisljeni-fakultet", displayName: "Ogledni fakultet" }, displayName: null, journalScope: "a".repeat(64), sessionTag: "b".repeat(64) },
  }));
  const empty = { notifications: [], nextBefore: null };
  await page.route("**/api/v1/notifications/digest", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications", (route) => route.fulfill({ json: empty }));
  await page.route("**/api/v1/notifications/questionnaires", (route) => route.fulfill({ json: empty }));
  await page.route("**/api/v1/notifications/mentorship-opened", (route) => route.fulfill({ json: empty }));
  await page.route("**/api/v1/notifications/course-announcements", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  // NF-S-ARHIVA-WEB: the bell also reads the student's retention warnings.
  await page.route("**/api/v1/notifications/retention-warnings", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/grades", (route) => route.fulfill({ json: { notifications: [], nextBefore: null } }));
  await page.route("**/api/v1/notifications/work-events", (route) => (workStatus === 200
    ? route.fulfill({ json: { notifications, nextBefore: null } })
    : route.fulfill({ status: workStatus, json: { error: "forbidden" } })));
  await page.route("**/api/v1/notifications/muted-kinds/all", async (route) => {
    if (route.request().method() === "PUT") muted = (route.request().postDataJSON() as { kinds: string[] }).kinds;
    await route.fulfill({ json: { kinds: muted } });
  });
  await page.goto("/aplikacija/");
  return writes;
}

test("shows the teacher's three lines with their links, passes axe and writes nothing on opening", async ({ page }) => {
  const writes = await teacherSession(page, [line(1, "submission_received"), line(2, "revision_sent"), line(3, "mentorship_requested", "c7000000-0000-4000-8000-000000000003")]);
  await page.getByRole("button", { name: "Obavijesti, nepročitanih: 3" }).click();
  await expect(page.getByRole("link", { name: /Student je predao rad/ })).toHaveAttribute("href", `/aplikacija/nastavnik/zadatak/${ASSIGNMENT}/predaje`);
  await expect(page.getByRole("link", { name: /Stigla je dorada/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Novi zahtjev za mentorstvo/ })).toHaveAttribute("href", "/aplikacija/nastavnik/radovi-uz-mentora");
  await expect(page.getByText(STUDENT)).toHaveCount(0);

  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(results.violations.filter((v) => BLOCKING.includes(v.impact ?? ""))).toEqual([]);
  expect(writes).toEqual([]);
});

test("an unknown kind is skipped without an error line", async ({ page }) => {
  await teacherSession(page, [line(1, "grade_published"), line(2, "revision_sent")]);
  await page.getByRole("button", { name: "Obavijesti, nepročitanih: 1" }).click();
  await expect(page.getByRole("link", { name: /Stigla je dorada/ })).toBeVisible();
  await expect(page.getByText(/nisu dostupne/)).toHaveCount(0);
});

test("a session without the teacher's inbox (403) shows no error", async ({ page }) => {
  await teacherSession(page, [], 403);
  await page.getByRole("button", { name: "Obavijesti" }).click();
  await expect(page.getByText(/nisu dostupne/)).toHaveCount(0);
});

test("the settings switch a teacher's kind off on the server and show it only after the answer", async ({ page }) => {
  const writes = await teacherSession(page, [line(1, "submission_received")]);
  await page.getByRole("button", { name: "Obavijesti, nepročitanih: 1" }).click();
  await page.getByRole("button", { name: "Postavke obavijesti" }).click();
  const box = page.getByRole("checkbox", { name: "Dorade studenata" });
  await expect(box).toBeChecked();
  await box.click(); // the box changes only after the server answers (B-6)
  await expect(box).not.toBeChecked();
  expect(writes.filter((w) => w.startsWith("PUT"))).toEqual([`PUT /api/v1/notifications/muted-kinds/all {"kinds":["revision_sent"]}`]);
});

for (const width of [320, 1280]) {
  test("empty notification filters lead back to the inbox at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    const writes = await teacherSession(page, [line(1, "submission_received")]);
    const bell = page.getByRole("button", { name: "Obavijesti, nepročitanih: 1" });
    await bell.click();
    const panel = page.getByRole("dialog", { name: "Popis obavijesti" });
    await panel.getByText("Pročitane", { exact: true }).click();
    const reset = panel.getByRole("button", { name: "Sve obavijesti", exact: true });
    await expect(reset).toBeVisible();
    expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await reset.click();
    await expect(panel.getByRole("heading", { name: "Obavijesti", exact: true })).toBeFocused();
    await expect(panel.getByRole("link", { name: /Student je predao rad/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(bell).toBeFocused();
    expect(writes).toEqual([]);
  });
}
