import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

// NTE-PRD-1 on a phone: the four views are all in sight with the order under them, and the bar over a
// selection is two rows that hide nothing of the page.
const id = (n: number) => `6d1b2c3d-4e5f-4a6b-8c7d-${String(n).padStart(12, "0")}`;
const K = id(1), A = id(2), S1 = id(3), S2 = id(4), S3 = id(5);
const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const course = { id: K, name: "Ogledni kolegij", academicYear: "2026/2027", aiPolicy: "partially_allowed", assignments: [
  { id: A, title: "Ogledni seminar", workType: "seminar_paper", opensAt: "2026-10-01T06:00:00.000Z", dueAt: "2026-12-15T22:59:00.000Z", currentVersion: 1, enrolledStudents: 3 }] };
const names = [[S1, "Ana"], [S2, "Iva"], [S3, "Luka"]] as const;
const work = (i: number, state: string, graded: boolean) => ({ assignmentId: A, documentId: state === "submitted" ? id(20 + i) : null, workState: state, title: "Ogledni seminar", workType: "seminar_paper", lastActivityAt: null, graded });

async function server(page: Page) {
  const route = (url: string, body: unknown) => page.route(url, (r) => r.fulfill(json(body)));
  await page.route("**/api/v1/**", (r) => { console.log("UNFAKED", new URL(r.request().url()).pathname); return r.fulfill({ status: 404, contentType: "application/json", body: '{"code":"not_found"}' }); });
  await route("**/api/v1/me", me({ roles: ["teacher"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }));
  await route("**/api/v1/notifications/conversation-messages*", { notifications: [], nextBefore: null });
  await route("**/api/v1/teacher/assignments/*/anonymous-grading", { state: "off", changedAt: null, changedByName: null, ungradedCount: 2 });
  await route("**/api/v1/teacher/assignments/*/submission-withdrawal", { allowed: true, changedAt: null });
  await route("**/api/v1/teacher/assignments/*/grade", { eligible: true });
  await route("**/api/v1/teacher/assignments/*/assessment-objections", { objections: [] });
  await route("**/api/v1/teacher/assignments/*/late-submission-exceptions", { exceptions: [] });
  await route("**/api/v1/teacher/assignments/*/anonymous-grading-v2", { state: "off", changedAt: null, changedByName: null, ungradedCount: 2, worksStarted: true });
  await route("**/api/v1/teacher/assignments/*/follow-up", { students: [] });
  await page.route("**/api/v1/teacher/assignments/*/submission-ids", (r) => r.fulfill({ json: { items: ((r.request().postDataJSON() as { documentIds: string[] }).documentIds).map((documentId, i) => ({ documentId, revision: 1, submissionId: `7a1b2c3d-4e5f-4a6b-8c7d-00000000000${i + 1}` })) } }));
  await route("**/api/v1/conversations*", { conversations: [], nextBefore: null });
  await route("**/api/v1/teacher/courses", { courses: [course] });
  await route(`**/api/v1/courses/${K}/team/view`, { role: "holder", holderId: id(9), assistants: [], students: [], groups: [] });
  await route(`**/api/v1/teacher/courses/${K}/students`, { students: names.map(([studentId, givenName], i) => ({ studentId, givenName, familyName: "Oglednić", groupName: "Grupa 1", assignments: [work(i, i < 2 ? "submitted" : "in_progress", false)] })) });
  await route(`**/api/v1/teacher/assignments/${A}/submissions`, { submissions: names.map(([studentId], i) => i < 2
    ? { studentId, documentId: id(20 + i), submitted: true, revision: 1, requestedMinute: i ? "2026-12-10T09:00:00.000Z" : "2026-12-16T09:00:00.000Z", afterDeadline: i === 0 }
    : { studentId, documentId: null, submitted: false, revision: null, requestedMinute: null, afterDeadline: null }) });
  await route(`**/api/v1/teacher/assignments/${A}/overview`, { students: names.map(([studentId, givenName], i) => ({ studentId, givenName, familyName: "Oglednić", groupName: "Grupa 1", submitted: i < 2, requestedMinute: i < 2 ? "2026-12-10T09:00:00.000Z" : null, afterDeadline: i < 2 ? i === 0 : null, evidenceRecord: i < 2 ? "continuous" : null })) });
  await route(`**/api/v1/teacher/assignments/${A}/deadline-extensions`, { extensions: [] });
  await route(`**/api/v1/teacher/assignments/${A}/late-exceptions`, { exceptions: [] });
  await route(`**/api/v1/teacher/assignments/${A}/extension-requests-v2`, { requests: [{ id: id(30), studentId: S3, kind: "extension", reasonId: null, proposedAt: "2026-12-30T22:59:00.000Z", note: "Ogledni razlog zahtjeva.", state: "pending", response: null, decidedBy: null, createdAt: "2026-12-20T09:00:00.000Z", decidedAt: null, extensionId: null, exceptionId: null }] });
  await route("**/api/v1/teacher/mentorship-requests", { requests: [{ requestId: id(40), student: { givenName: "Marko", familyName: "Oglednić" }, workType: "bachelor_thesis", requestedAt: "2026-12-18T09:00:00.000Z" }] });
  await route("**/api/v1/teacher/assignments/*/rubric", { version: 1, criteria: [{ id: "k1", title: "Argument", levels: [{ label: "Slabo", descriptor: "" }, { label: "Dobro", descriptor: "" }, { label: "Izvrsno", descriptor: "" }] }] });
}

for (const width of [390, 320]) {
  test.describe(`${width} px`, () => {
    test.use({ viewport: { width, height: 800 } });

    test("the four views are visible and the order stands under them", async ({ page }) => {
      await server(page);
      await page.goto(`/aplikacija/nastavnik/zadatak/${A}/predaje`);
      const line = page.getByTestId("predaje-filtri");
      const views = line.getByRole("button");
      await expect(views).toHaveCount(4);
      for (const view of await views.all()) await expect(view).toBeInViewport({ ratio: 1 });
      const order = (await line.getByRole("combobox").boundingBox())!;
      for (const view of await views.all()) {
        const box = (await view.boundingBox())!;
        expect(order.y).toBeGreaterThanOrEqual(box.y + box.height - 2);
      }
    });

    test("the selection bar has two rows and the page can be read to its end", async ({ page }) => {
      await server(page);
      await page.goto(`/aplikacija/nastavnik/zadatak/${A}/predaje`);
      await page.getByRole("checkbox", { name: /^Odaberi: / }).first().check();
      const bar = page.getByTestId("skupno-bar").locator("[data-active]");
      await expect(bar.getByRole("button", { name: "Poništi odabir" })).toHaveText("×");
      const tops = await bar.locator("button:visible").evaluateAll((buttons) =>
        buttons.map((button) => Math.round(button.getBoundingClientRect().top + button.getBoundingClientRect().height / 2)));
      expect(tops.reduce<number[]>((rows, top) => (rows.some((row) => Math.abs(row - top) < 20) ? rows : [...rows, top]), [])).toHaveLength(2);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const top = (await bar.boundingBox())!.y;
      const last = page.getByRole("heading", { name: "Prigovori na procjenu" }).locator("xpath=..");
      await expect.poll(async () => { const box = (await last.boundingBox())!; return box.y + box.height; }).toBeLessThanOrEqual(top);
    });
  });
}
