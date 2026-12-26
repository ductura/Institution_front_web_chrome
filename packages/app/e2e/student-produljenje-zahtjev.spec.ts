// NF-S-PRODULJ-WEB: the student asks for a longer deadline on the page of the course, the teacher approves it on the
// inbox of the task, and the student then sees the answer and the new deadline. A request is "poslan" only after the
// server's answer, a waiting one can be withdrawn, and the form has no violation (axe, WCAG 2.2 AA). ARH-E1: the request
// is filed, read, withdrawn and decided through the extension contract with the student's reason (N-13) and its kind:
// after the deadline the same panel asks for a late submission. No old deadline-requests route is called. The server is
// faked and keeps the state the requests change; every person, course and id is invented.
import AxeBuilder from "@axe-core/playwright";

import { setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d61";
const A1 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d71";
const S1 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d91";
const TEACHER = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0da1";
const REQ = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0db1";
const EXT = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0dc1";
const NAME = "Ogledni kolegij zahtjeva";
const TITLE = "Ogledni esej";
const DUE = "2099-12-15T22:59:00.000Z";
const PAST_DUE = "2020-12-15T22:59:00.000Z";
const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

type State = {
  role: "student" | "teacher"; requests: Record<string, unknown>[]; dueAt: string; filed: unknown[]; withdrawn: string[]; refuseFiling: boolean; loseAnswer: boolean;
  decided: unknown[]; oldCalls: string[];
};
async function server(page: Page): Promise<State> {
  const state: State = { role: "student", requests: [], dueAt: DUE, filed: [], withdrawn: [], refuseFiling: false, loseAnswer: false, decided: [], oldCalls: [] };
  const course = () => ({
    course: { courseId: COURSE, name: NAME, academicYear: "2026/2027", ects: null, semester: null, status: null, holder: null, hours: [],
      links: { syllabus: null, merlin: null, studomat: null, examTerms: null }, source: null, retrievedAt: null },
    assignments: [{ assignmentId: A1, title: TITLE, courseId: COURSE, courseName: NAME, opensAt: "2026-10-01T08:00:00.000Z", dueAt: state.dueAt, workState: "in_progress" }],
    passingRules: null,
  });
  await page.route("**/api/v1/me", (route) => route.fulfill(json(state.role === "student"
    ? me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } })
    : me({ roles: ["teacher"], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" } }))));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill(json({ courses: [] })));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill(json({ assignments: [] })));
  await page.route("**/api/v1/student/assignment-submissions", (route) => route.fulfill(json({ assignments: [] })));
  await page.route("**/api/v1/student/enrollments", (route) => route.fulfill(json({ enrollments: [{ courseId: COURSE, courseName: NAME, academicYear: "2026/2027", group: null, enrolledAt: "2026-10-01T08:00:00.000Z" }] })));
  await page.route(`**/api/v1/student/courses/${COURSE}`, (route) => route.fulfill(json(course())));
  for (const path of ["notifications/questionnaires", "notifications/mentorship-opened", "notifications"]) {
    await page.route(`**/api/v1/${path}`, (route) => route.fulfill(json({ notifications: [], nextBefore: null })));
  }
  await page.route("**/api/v1/notifications/muted-kinds", (route) => route.fulfill(json({ kinds: [] })));

  // The student's requests of both kinds: the list, the filing and the withdrawal of the extension contract (ARH-E1).
  await page.route(`**/api/v1/student/assignments/${A1}/extension-requests-v2`, (route) => route.fulfill(json({ requests: state.requests })));
  await page.route(`**/api/v1/student/assignments/${A1}/extension-requests`, async (route) => {
    const body = route.request().postDataJSON() as { reasonId: string; note: string; proposedAt: string; kind: string };
    state.filed.push(body);
    if (state.refuseFiling) return route.fulfill(json({ error: "invalid_input", code: "invalid_input", messageKey: "errors.invalid", status: 422, requestId: REQ }, 422));
    const made = { id: REQ, kind: body.kind, reasonId: body.reasonId, note: body.note, proposedAt: body.proposedAt, state: "pending", response: null, createdAt: "2026-12-10T09:00:00.000Z", decidedAt: null };
    state.requests = [made];
    if (state.loseAnswer) return route.fulfill(json({ error: "unavailable", code: "unavailable", messageKey: "errors.unavailable", status: 503, requestId: REQ }, 503));
    return route.fulfill(json({ request: made }, 201));
  });
  await page.route(`**/api/v1/student/assignments/${A1}/extension-requests/${REQ}`, (route) => {
    if (route.request().method() !== "DELETE") return route.fallback();
    state.withdrawn.push(REQ);
    state.requests = state.requests.map((r) => ({ ...r, state: "withdrawn" }));
    return route.fulfill(json({ request: state.requests[0] }));
  });
  // The old routes are not called any more, by either role; a call is recorded so the tests can say so.
  await page.route(/\/api\/v1\/(student|teacher)\/assignments\/[^/]+\/deadline-requests/, (route) => {
    state.oldCalls.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`);
    return route.fulfill(json({ error: "unavailable", code: "unavailable", messageKey: "errors.unavailable", status: 503, requestId: REQ }, 503));
  });

  // The teacher's side, as far as this flow needs it.
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill(json({ courses: [{
    id: COURSE, name: NAME, academicYear: "2026/2027", aiPolicy: "partially_allowed",
    assignments: [{ id: A1, title: TITLE, workType: "seminar_paper", opensAt: "2026-10-01T06:00:00.000Z", dueAt: DUE, currentVersion: 1, enrolledStudents: 1 }],
  }] })));
  await page.route(`**/api/v1/courses/${COURSE}/team/view`, (route) => route.fulfill(json({ role: "holder", holderId: TEACHER, assistants: [], students: [], groups: [] })));
  await page.route(`**/api/v1/teacher/assignments/${A1}/submissions`, (route) => route.fulfill(json({ submissions: [] })));
  await page.route(`**/api/v1/teacher/assignments/${A1}/overview`, (route) => route.fulfill(json({ students: [{
    studentId: S1, givenName: "Iva", familyName: "Oglednić", groupName: "Grupa 1", submitted: false, requestedMinute: null, afterDeadline: null, evidenceRecord: null }] })));
  await page.route(`**/api/v1/teacher/courses/${COURSE}/students`, (route) => route.fulfill(json({ students: [
    { studentId: S1, givenName: "Iva", familyName: "Oglednić", groupName: "Grupa 1", assignments: [{ assignmentId: A1, documentId: null, workState: "not_started" }] }] })));
  await page.route(`**/api/v1/teacher/assignments/${A1}/deadline-extensions`, (route) => route.request().method() === "GET"
    ? route.fulfill(json({ extensions: state.dueAt === DUE ? [] : [{ id: EXT, scope: "one", studentId: S1, previousDueAt: DUE, dueAt: state.dueAt, reasonId: "justified", createdBy: TEACHER, createdAt: "2026-12-10T10:00:00.000Z" }] }))
    : route.fallback());
  await page.route(`**/api/v1/teacher/assignments/${A1}/late-exceptions`, (route) => route.fulfill(json({ exceptions: [] })));
  await page.route(`**/api/v1/teacher/assignments/${A1}/extension-requests-v2`, (route) => route.fulfill(json({ requests: state.requests.map((r) => ({
    ...r, studentId: S1, decidedBy: null, extensionId: null, exceptionId: null })) })));
  await page.route(`**/api/v1/teacher/assignments/${A1}/extension-requests/${REQ}/decision`, async (route) => {
    state.decided.push(route.request().postDataJSON());
    const found = state.requests[0] as { proposedAt: string };
    const decided = { ...found, state: "approved", response: "Dogovoreno.", decidedAt: "2026-12-10T10:00:00.000Z" };
    state.requests = [decided];
    state.dueAt = found.proposedAt;
    return route.fulfill(json({ request: { ...decided, studentId: S1, decidedBy: TEACHER, extensionId: EXT, exceptionId: null } }));
  });
  return state;
}

async function axe(page: Page, include: string) {
  const results = await new AxeBuilder({ page }).include(include).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
}

async function openCourse(page: Page, kind: "extension" | "late_exception" = "extension") {
  await page.goto(`/aplikacija/student/moji-kolegiji/${COURSE}`);
  // The course's one task is the chosen one, with its request beside it.
  await expect(page.getByRole("region", { name: "Odabrani zadatak" }).getByRole("heading", { name: TITLE })).toBeVisible();
  const panel = page.getByTestId("produljenje-panel");
  await expect(panel).toHaveAttribute("data-kind", kind);
  return panel;
}

async function fillForm(panel: ReturnType<Page["getByTestId"]>, due: string, reason: string, reasonId = "technical") {
  await panel.getByRole("button", { name: "Zatraži produljenje" }).click();
  await panel.getByLabel("Predloženi rok").fill(due);
  await panel.getByLabel("Vrsta razloga").selectOption(reasonId);
  await panel.getByLabel("Razlog", { exact: true }).fill(reason);
}

test("the student asks, the teacher approves, the student sees the answer and the new deadline", async ({ page }) => {
  const state = await server(page);
  const panel = await openCourse(page);
  await expect(panel.getByRole("button", { name: "Zatraži produljenje" })).toBeVisible();
  await fillForm(panel, "20. 12. 2099. 23:59", "Ogledni razlog: bolest u obitelji.");
  await axe(page, '[data-testid="produljenje-panel"]');
  await panel.getByRole("button", { name: "Pošalji zahtjev" }).click();

  await expect(panel.getByTestId("produljenje-poruka")).toContainText("Zahtjev je poslan.");
  await expect(panel.getByTestId("produljenje-stanje")).toContainText("Zahtjev čeka odgovor nastavnika.");
  expect(state.filed).toHaveLength(1);
  // The student's reason reaches the server (N-13), with the note and the proposed deadline.
  expect(state.filed[0]).toMatchObject({ kind: "extension", reasonId: "technical", note: "Ogledni razlog: bolest u obitelji." });

  state.role = "teacher";
  await page.goto(`/aplikacija/nastavnik/zadatak/${A1}/produljenje`);
  const inbox = page.getByRole("region", { name: "Zahtjevi studenata" });
  await inbox.getByRole("button", { name: "Pregledaj" }).click();
  // The student's reason is shown and offered as the approval's reason; the teacher may change it.
  await expect(inbox.getByText("Razlog studenta: Tehnička poteškoća. Ogledni razlog: bolest u obitelji.")).toBeVisible();
  await inbox.getByRole("button", { name: "Odobri", exact: true }).click();
  await expect(inbox.getByLabel("Razlog odobrenja")).toHaveValue("technical");
  await inbox.getByLabel("Razlog odobrenja").selectOption("justified");
  await inbox.getByRole("button", { name: "Potvrdi odobrenje" }).click();
  await expect(page.getByTestId("n13-request-note")).toContainText("Zahtjev je odobren.");
  expect(state.decided).toEqual([{ decision: "approve", reasonId: "justified", kind: "extension" }]);

  state.role = "student";
  const again = await openCourse(page);
  await expect(again.getByTestId("produljenje-stanje")).toContainText("Zahtjev je odobren.");
  await expect(again.getByTestId("produljenje-stanje")).toContainText("Dogovoreno.");
  // The new deadline is the one the student proposed on the Zagreb clock, whatever zone the browser runs in.
  await expect(again.getByTestId("produljenje-stanje")).toContainText("20. prosinca 2099. u 23:59");
  await expect(page.getByRole("region", { name: "Odabrani zadatak" }).getByText("20. 12. u 23:59")).toBeVisible();
  expect(state.oldCalls).toEqual([]);
});

test("a waiting request is withdrawn, and 'withdrawn' appears only after the server answered", async ({ page }) => {
  const state = await server(page);
  const panel = await openCourse(page);
  await fillForm(panel, "20. 12. 2099. 23:59", "Ogledni razlog.");
  await panel.getByRole("button", { name: "Pošalji zahtjev" }).click();
  await panel.getByRole("button", { name: "Povuci zahtjev" }).click();
  await expect(panel.getByTestId("produljenje-poruka")).toContainText("Zahtjev je povučen.");
  await expect(panel.getByRole("button", { name: "Zatraži produljenje" })).toBeVisible();
  expect(state.withdrawn).toEqual([REQ]);
  expect(state.oldCalls).toEqual([]);
});

for (const theme of ["light", "dark"] as const) {
  test(`after the deadline the student asks for a late submission and withdraws it, ${theme}`, async ({ page }) => {
    const state = await server(page);
    state.dueAt = PAST_DUE;
    const panel = await openCourse(page, "late_exception");
    await setTheme(page, theme);
    await expect(panel.getByRole("button", { name: "Zatraži produljenje" })).toHaveCount(0);
    await panel.getByRole("button", { name: "Zatraži kasnu predaju" }).click();
    await panel.getByLabel("Do kada želite predati").fill("20. 12. 2099. 23:59");
    await panel.getByLabel("Vrsta razloga").selectOption("technical");
    await panel.getByLabel("Razlog", { exact: true }).fill("Ogledni razlog.");
    await axe(page, '[data-testid="produljenje-panel"]');
    await panel.getByRole("button", { name: "Pošalji zahtjev" }).click();
    await expect(panel.getByTestId("produljenje-stanje")).toContainText("Zahtjev čeka odgovor nastavnika.");
    expect(state.filed).toHaveLength(1);
    expect(state.filed[0]).toMatchObject({ kind: "late_exception", reasonId: "technical", note: "Ogledni razlog." });
    await axe(page, '[data-testid="produljenje-panel"]');
    await panel.getByRole("button", { name: "Povuci zahtjev" }).click();
    await expect(panel.getByTestId("produljenje-poruka")).toContainText("Zahtjev je povučen.");
    await expect(panel.getByRole("button", { name: "Zatraži kasnu predaju" })).toBeVisible();
    expect(state.withdrawn).toEqual([REQ]);
    expect(state.oldCalls).toEqual([]);
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`after the deadline the teacher's answer to the extension stays, under its own name, ${theme}`, async ({ page }) => {
    const state = await server(page);
    state.dueAt = PAST_DUE;
    state.requests = [{ id: REQ, kind: "extension", reasonId: "technical", note: "Ogledni razlog.", proposedAt: "2020-12-20T22:59:00.000Z", state: "declined",
      response: "Ogledni odgovor: rok ostaje isti.", createdAt: "2020-12-10T09:00:00.000Z", decidedAt: "2020-12-11T09:00:00.000Z" }];
    const panel = await openCourse(page, "late_exception");
    await setTheme(page, theme);
    await expect(page.getByRole("region", { name: "Zahtjev za produljenje roka" })).toBeVisible();
    await expect(panel.getByTestId("produljenje-stanje")).toContainText("Ogledni odgovor: rok ostaje isti.");
    await expect(panel.getByRole("button", { name: "Zatraži kasnu predaju" })).toBeVisible();
    await axe(page, '[data-testid="produljenje-panel"]');
  });
}

test("by keyboard, a request whose answer was lost: the check ends the doubt and the focus stays in the panel", async ({ page }) => {
  const state = await server(page);
  state.loseAnswer = true;
  const panel = await openCourse(page);
  await panel.getByRole("button", { name: "Zatraži produljenje" }).press("Enter");
  await expect(panel.getByLabel("Predloženi rok")).toBeFocused();
  await panel.getByLabel("Predloženi rok").fill("20. 12. 2099. 23:59");
  await panel.getByLabel("Vrsta razloga").selectOption("technical");
  await panel.getByLabel("Razlog", { exact: true }).fill("Ogledni razlog.");
  await panel.getByRole("button", { name: "Pošalji zahtjev" }).press("Enter");
  await expect(panel.getByTestId("produljenje-poruka")).toContainText("Nije poznato je li zahtjev zabilježen.");
  await panel.getByRole("button", { name: "Provjeri stanje" }).press("Enter");
  await expect(panel.getByTestId("produljenje-stanje")).toContainText("Zahtjev čeka odgovor nastavnika.");
  await expect(panel.getByTestId("produljenje-poruka")).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "Pošalji zahtjev" })).toHaveCount(0);
  await expect(panel).toBeFocused();
  await panel.getByRole("button", { name: "Povuci zahtjev" }).press("Enter");
  await expect(panel.getByTestId("produljenje-poruka")).toContainText("Zahtjev je povučen.");
  await expect(panel).toBeFocused();
  // The same data again are a new request, with a key of their own.
  state.loseAnswer = false;
  await fillForm(panel, "20. 12. 2099. 23:59", "Ogledni razlog.");
  await panel.getByRole("button", { name: "Pošalji zahtjev" }).click();
  await expect(panel.getByTestId("produljenje-poruka")).toContainText("Zahtjev je poslan.");
  const keys = state.filed.map((f) => (f as { requestKey: string }).requestKey);
  expect(keys).toHaveLength(2);
  expect(keys[1]).not.toBe(keys[0]);
  expect(state.oldCalls).toEqual([]);
});

test("a refused request is not 'sent' and the form stays; a date before the deadline never leaves the page", async ({ page }) => {
  const state = await server(page);
  state.refuseFiling = true;
  const panel = await openCourse(page);
  await fillForm(panel, "10. 12. 2099. 12:00", "Ogledni razlog.");
  await panel.getByRole("button", { name: "Pošalji zahtjev" }).click();
  await expect(panel.getByRole("alert")).toContainText("Predloženi rok mora biti nakon trenutačnog roka.");
  expect(state.filed).toEqual([]);
  await panel.getByLabel("Predloženi rok").fill("20. 12. 2099. 23:59");
  await panel.getByRole("button", { name: "Pošalji zahtjev" }).click();
  await expect(panel.getByTestId("produljenje-poruka")).toContainText("Poslužitelj nije prihvatio zahtjev.");
  await expect(panel.getByTestId("produljenje-poruka")).not.toContainText("Zahtjev je poslan.");
  await expect(panel.getByRole("button", { name: "Pošalji zahtjev" })).toBeVisible();
});
