// NF-S-PRODULJ-NAST-WEB: the teacher's inbox of students' requests on "Produljenje roka". An approval is made through
// teacher.extension-request-decision.post (ARH-E1; both kinds are read from teacher.extension-requests-second.get and decided
// with their kind) and shows at once in the list "Produljeni rokovi"; a decline changes no deadline; the open count is on the task card of "Moji kolegiji"; no figure per student. axe at 390 and 1280 px in
// both themes, and the keyboard. The server is faked per test and keeps the state a decision changes; invented data only.
import AxeBuilder from "@axe-core/playwright";

import { settle, setTheme, BLOCKING, WCAG_TAGS, hiddenFocus } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const K1 = "6d1d0e9f-8a7b-4c6d-9e5f-4a3b2c1d0e11";
const A1 = "6d1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c11";
const S1 = "6d2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c21";
const S2 = "6d2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c22";
const TEACHER = "6d3b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c31";
const R1 = "6d5b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c51";
const R2 = "6d5b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c52";
const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

const DUE = "2099-12-15T22:59:00.000Z";
const COURSE = {
  id: K1, name: "Ogledni kolegij zahtjeva", academicYear: "2026/2027", aiPolicy: "partially_allowed",
  assignments: [{ id: A1, title: "Ogledni seminar zahtjeva", workType: "seminar_paper", opensAt: "2026-10-01T06:00:00.000Z", dueAt: DUE, currentVersion: 1, enrolledStudents: 2 }],
};
const student = (studentId: string, givenName: string) => ({
  studentId, givenName, familyName: "Oglednić", groupName: "Grupa 1", submitted: false, requestedMinute: null, afterDeadline: null, evidenceRecord: null,
});
type Req = { id: string; studentId: string; proposedAt: string; state: string } & Record<string, unknown>;
const request = (id: string, studentId: string, proposedAt: string, over: Record<string, unknown> = {}): Req => ({
  id, studentId, kind: "extension", reasonId: null, proposedAt, note: `Ogledni razlog zahtjeva ${id.slice(-2)}.`, state: "pending", response: null,
  decidedBy: null, createdAt: "2026-12-01T09:00:00.000Z", decidedAt: null, extensionId: null, exceptionId: null, ...over,
});

/** The faked server: a decision turns the request into approved/declined and an approval adds the extension. */
async function server(page: Page, opts: { refuseApproval?: boolean; late?: boolean } = {}) {
  const state: { requests: Req[]; extensions: unknown[]; decisions: unknown[] } = {
    requests: [request(R1, S1, "2099-12-20T22:59:00.000Z"), request(R2, S2, "2099-12-22T22:59:00.000Z", opts.late ? { kind: "late_exception" } : {})],
    extensions: [],
    decisions: [],
  };
  await page.route("**/api/v1/me", (route) => route.fulfill(json(me({
    roles: ["teacher"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" },
  }))));
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill(json({ courses: [COURSE] })));
  await page.route(`**/api/v1/courses/${K1}/team/view`, (route) => route.fulfill(json({ role: "holder", holderId: TEACHER, assistants: [], students: [], groups: [] })));
  await page.route(`**/api/v1/teacher/assignments/${A1}/submissions`, (route) => route.fulfill(json({ submissions: [] })));
  await page.route(`**/api/v1/teacher/assignments/${A1}/overview`, (route) => route.fulfill(json({ students: [student(S1, "Ana"), student(S2, "Iva")] })));
  await page.route(`**/api/v1/teacher/courses/${K1}/students`, (route) => route.fulfill(json({ students: [
    { studentId: S1, givenName: "Ana", familyName: "Oglednić", groupName: "Grupa 1", assignments: [{ assignmentId: A1, documentId: null, workState: "not_started" }] },
    { studentId: S2, givenName: "Iva", familyName: "Oglednić", groupName: "Grupa 1", assignments: [{ assignmentId: A1, documentId: null, workState: "not_started" }] },
  ] })));
  await page.route(`**/api/v1/teacher/assignments/${A1}/deadline-extensions`, (route) => route.request().method() === "GET"
    ? route.fulfill(json({ extensions: state.extensions })) : route.fallback());
  await page.route(`**/api/v1/teacher/assignments/${A1}/late-exceptions`, (route) => route.fulfill(json({ exceptions: [] })));
  await page.route(`**/api/v1/teacher/assignments/${A1}/extension-requests-v2`, (route) => route.fulfill(json({ requests: state.requests })));
  await page.route(`**/api/v1/teacher/assignments/${A1}/extension-requests/*/decision`, async (route) => {
    const id = route.request().url().split("/").at(-2)!;
    const body = route.request().postDataJSON() as { decision: "approve" | "decline"; kind?: string };
    state.decisions.push({ id, ...body });
    const found = state.requests.find((r) => r.id === id);
    // The server knows a request only under its own kind.
    if (found !== undefined && body.kind !== found.kind) return route.fulfill(json({ error: "not_found", code: "not_found", messageKey: "errors.notFound", status: 404, requestId: R1 }, 404));
    const late = found?.kind === "late_exception";
    if (found === undefined || found.state !== "pending") return route.fulfill(json({ error: "conflict", code: "conflict", messageKey: "errors.conflict", status: 409, requestId: R1 }, 409));
    if (body.decision === "approve" && opts.refuseApproval) return route.fulfill(json({ error: "invalid_input", code: "invalid_input", messageKey: "errors.invalid", status: 422, requestId: R1 }, 422));
    const decided = { ...found, state: body.decision === "approve" ? "approved" : "declined", decidedBy: TEACHER, decidedAt: "2026-12-10T10:00:00.000Z",
      extensionId: body.decision === "approve" && !late ? "6d4b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c41" : null,
      exceptionId: body.decision === "approve" && late ? "6d4b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c42" : null };
    state.requests = state.requests.map((r) => (r.id === id ? decided : r));
    if (body.decision === "approve" && !late) {
      state.extensions.push({ id: "6d4b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c41", scope: "one", studentId: found.studentId, previousDueAt: DUE,
        dueAt: found.proposedAt, reasonId: "justified", createdBy: TEACHER, createdAt: "2026-12-10T10:00:00.000Z" });
    }
    return route.fulfill(json({ request: decided }));
  });
  return state;
}

async function axe(page: Page) {
  await settle(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations.filter((v) => BLOCKING.includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

const inbox = (page: Page) => page.getByRole("region", { name: "Zahtjevi studenata" });
const rows = (page: Page) => inbox(page).getByTestId("n13-request");

test("approval: the request leaves the inbox and the extension shows at once in 'Produljeni rokovi'", async ({ page }) => {
  const state = await server(page);
  await page.goto(`/aplikacija/nastavnik/zadatak/${A1}/produljenje`);
  await expect(rows(page)).toHaveCount(2);
  await expect(inbox(page)).toContainText("Otvorenih zahtjeva: 2");
  await expect(rows(page).first()).toContainText("Ana Oglednić");
  await expect(rows(page).first()).toContainText("Predloženi datum 20. 12. 2099. u 23:59");
  await expect(rows(page).first()).toContainText("Ogledni razlog zahtjeva 51.");

  const first = rows(page).first();
  await first.getByRole("button", { name: "Pregledaj" }).click();
  await first.getByRole("button", { name: "Odobri", exact: true }).click();
  await first.getByLabel("Razlog odobrenja").selectOption("justified");
  await first.getByRole("button", { name: "Dodaj poruku studentu" }).click();
  await first.getByLabel("Odgovor studentu").fill("Dogovoreno.");
  await first.getByRole("button", { name: "Potvrdi odobrenje" }).click();

  await expect(page.getByTestId("n13-request-note")).toContainText("Zahtjev je odobren.");
  await expect(rows(page)).toHaveCount(1);
  await expect(inbox(page)).toContainText("Otvorenih zahtjeva: 1");
  const list = page.getByRole("region", { name: "Produljeni rokovi" });
  await expect(list.getByTestId("n13-extension")).toHaveCount(1);
  await expect(list.getByTestId("n13-extension")).toContainText("Novi rok 20. 12. 2099. u 23:59");
  expect(state.decisions).toEqual([{ id: R1, decision: "approve", reasonId: "justified", response: "Dogovoreno.", kind: "extension" }]);
});

test("decline: nothing is added to the extensions and the response goes with the decision", async ({ page }) => {
  const state = await server(page);
  await page.goto(`/aplikacija/nastavnik/zadatak/${A1}/produljenje`);
  const second = rows(page).nth(1);
  await second.getByRole("button", { name: "Pregledaj" }).click();
  await second.getByRole("button", { name: "Odbij", exact: true }).click();
  await second.getByLabel("Odgovor studentu").fill("Rok ostaje.");
  await second.getByRole("button", { name: "Pošalji odbijanje" }).click();
  await expect(page.getByTestId("n13-request-note")).toContainText("Zahtjev je odbijen.");
  await expect(rows(page)).toHaveCount(1);
  await expect(page.getByRole("region", { name: "Produljeni rokovi" })).toContainText("Nijedan rok nije produljen.");
  expect(state.decisions).toEqual([{ id: R2, decision: "decline", response: "Rok ostaje.", kind: "extension" }]);
});

test("both kinds stand apart in the closed row, and a late submission is approved as one", async ({ page }) => {
  const state = await server(page, { late: true });
  await page.goto(`/aplikacija/nastavnik/zadatak/${A1}/produljenje`);
  await expect(rows(page).first()).toContainText("Produljenje roka, do 20. 12. 2099. u 23:59");
  const late = rows(page).nth(1);
  await expect(late).toContainText("Predaja nakon roka, do 22. 12. 2099. u 23:59");
  await late.getByRole("button", { name: "Pregledaj" }).click();
  expect(await axe(page)).toEqual([]);
  await late.getByRole("button", { name: "Odobri", exact: true }).click();
  await late.getByLabel("Razlog odobrenja").selectOption("agreement");
  await late.getByRole("button", { name: "Potvrdi odobrenje" }).click();
  await expect(page.getByTestId("n13-request-note")).toContainText("Zahtjev je odobren.");
  await expect(rows(page)).toHaveCount(1);
  // A late exception moves no deadline, so the list of extensions stays empty.
  await expect(page.getByRole("region", { name: "Produljeni rokovi" })).toContainText("Nijedan rok nije produljen.");
  expect(state.decisions).toEqual([{ id: R2, decision: "approve", reasonId: "agreement", kind: "late_exception" }]);
});

test("a refused approval keeps the request open and says why; approving needs a reason", async ({ page }) => {
  const state = await server(page, { refuseApproval: true });
  await page.goto(`/aplikacija/nastavnik/zadatak/${A1}/produljenje`);
  const first = rows(page).first();
  await first.getByRole("button", { name: "Pregledaj" }).click();
  await first.getByRole("button", { name: "Odobri", exact: true }).click();
  await first.getByRole("button", { name: "Potvrdi odobrenje" }).click();
  await expect(first.getByRole("alert")).toHaveText("Za odobrenje odaberite razlog.");
  expect(state.decisions).toEqual([]);
  await first.getByLabel("Razlog odobrenja").selectOption("technical");
  await first.getByRole("button", { name: "Potvrdi odobrenje" }).click();
  await expect(page.getByTestId("n13-request-note")).toContainText("Odluka nije zabilježena.");
  await expect(rows(page)).toHaveCount(2);
});

test("the task card of 'Moji kolegiji' says the open count of the task, and no figure per student", async ({ page }) => {
  await server(page);
  await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${K1}`);
  await page.getByRole("button", { name: "Pojedinosti zadatka: Ogledni seminar zahtjeva" }).click();
  const count = page.getByTestId("open-requests");
  await expect(count).toContainText("Otvorenih zahtjeva: 2");
  await count.getByRole("link", { name: /Pregledaj zahtjeve studenata/ }).click();
  await expect(page).toHaveURL(new RegExp(`/nastavnik/zadatak/${A1}/produljenje$`));
});

test("by keyboard: the two decisions, then the field of the chosen one and its confirmation", async ({ page }) => {
  await server(page);
  await page.goto(`/aplikacija/nastavnik/zadatak/${A1}/produljenje`);
  const first = rows(page).first();
  const button = (name: string) => first.getByRole("button", { name, exact: true });
  await first.getByRole("button", { name: "Pregledaj" }).press("Enter");
  await page.keyboard.press("Tab");
  await expect(button("Odobri")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button("Odbij")).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(first.getByLabel("Odgovor studentu")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button("Pošalji odbijanje")).toBeFocused();
});

for (const width of [390, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    test(`axe and focus: the inbox, ${width} px, ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await server(page);
      await page.goto(`/aplikacija/nastavnik/zadatak/${A1}/produljenje`);
      await setTheme(page, theme);
      await expect(rows(page)).toHaveCount(2);
      expect(await axe(page)).toEqual([]);
      const first = rows(page).first();
      await expect(first.getByRole("button", { name: "Odobri", exact: true })).toBeHidden();
      await first.getByRole("button", { name: "Pregledaj" }).click();
      await expect(first.getByRole("button", { name: "Odobri", exact: true })).toBeVisible();
      expect(await axe(page)).toEqual([]);
      expect(await hiddenFocus(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    });
  }
}
