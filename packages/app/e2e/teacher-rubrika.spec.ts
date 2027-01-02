// FUN-RUBRIKA-WEB: the rubric from creation to the marks, over a fake server that keeps the rubric between
// requests. Creating, editing with the version, taking criteria over from another assignment, what the student
// reads (RubricCard) and the level marks in the review of a work (RubricMarks). Every name and text is invented.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { startWithEditorPanel } from "./open-editor-panel";
import { openWorkFolds } from "./fixtures/folds";
import type * as ContractVectors from "../../../src/client/migration-contract-vectors.generated.json";

import type { TeacherCourse } from "../../../src/components/teacher/teacher-courses-read";
import { rubricLiveHr as live, rubricTakeHr as take, rubricTemplateHr as template } from "../src/host/teacher/rubric/messages.hr";
import { me } from "./fixtures/me";

const fixtures = JSON.parse(readFileSync(new URL("./fixtures/teacher.json", import.meta.url), "utf8")) as {
  "teacher.courses.get": { courses: TeacherCourse[] };
};
const vectors = JSON.parse(readFileSync(new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as typeof ContractVectors;
const profile = vectors.find((v) => v.route === "profile.me.get" && v.name === "teacher-without-name")!.response.body;
const course = fixtures["teacher.courses.get"].courses[0]!;
const EDITED = "a04d5e6f-7081-4c93-9da4-e5f607182904";
const SOURCE = "b15e6f70-8192-4da4-8ea5-f6081829a015";
const NEW_ID = "12345678-0000-4000-8000-000000000001";
const DOCUMENT = "izmisljeni-rad-0001";
const current = {
  assignmentId: EDITED, courseId: course.id, versionNo: 2, title: "Ogledni seminar", instructions: "Upute za ogledni zadatak.",
  workType: "seminar_paper", opensAt: "2026-10-01T06:00:00.000Z", dueAt: "2027-01-31T22:59:00.000Z", aiPolicy: "partially_allowed",
  aiPurposes: ["proofreading"], evidenceProfile: "basic", importAllowed: false, wordMin: 1500, wordMax: 2500,
};
const levels = (p: string) => [1, 2, 3].map((n) => ({ label: `${p} ${n}`, descriptor: `Ogledni opis ${n}.` }));
type Criterion = { id: string; title: string; levels: { label: string; descriptor: string }[] };
const criterion = (id: string, title: string): Criterion => ({ id, title, levels: levels(title) });
const courses = { courses: [{ ...course, assignments: [
  { id: EDITED, title: "Ogledni seminar", workType: "seminar_paper", opensAt: current.opensAt, dueAt: current.dueAt, currentVersion: 2, enrolledStudents: 3 },
  { id: SOURCE, title: "Ogledni referat", workType: "essay", opensAt: current.opensAt, dueAt: current.dueAt, currentVersion: 1, enrolledStudents: 3 },
] }] };

/** The fake server's rubrics: the version only counts up when a PUT carries the version that is stored. */
async function fakeServer(page: Page, rubrics: Map<string, { version: number; criteria: Criterion[] }>, puts: { id: string; body: { expectedVersion: number; criteria: Criterion[] } }[]) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: { ...profile, roles: ["teacher"] } }));
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill({ json: courses }));
  await page.route(`**/api/v1/institution/assignments/${EDITED}`, (route) => route.fulfill({ json: current }));
  await page.route(`**/api/v1/teacher/assignments/${NEW_ID}/declaration-required`, (route) => route.fulfill({ json: { required: true, changedAt: null } }));
  await page.route(`**/api/v1/institution/courses/${course.id}/assignments`, (route) => route.fulfill({ status: 201, json: { id: NEW_ID } }));
  // A server that holds no weights or points: the empty scale of the version stored.
  await page.route("**/api/v1/teacher/assignments/*/rubric/scale", (route) => {
    const id = new URL(route.request().url()).pathname.split("/").at(-3)!;
    return route.fulfill({ json: { version: rubrics.get(id)?.version ?? 0, scale: [] } });
  });
  await page.route("**/api/v1/teacher/assignments/*/rubric", async (route) => {
    const id = new URL(route.request().url()).pathname.split("/").at(-2)!;
    const stored = rubrics.get(id) ?? { version: 0, criteria: [] };
    if (route.request().method() === "GET") return route.fulfill({ json: stored });
    const body = route.request().postDataJSON() as { expectedVersion: number; criteria: Criterion[] };
    puts.push({ id, body });
    if (body.expectedVersion !== stored.version) return route.fulfill({ status: 409, json: { code: "conflict" } });
    const next = { version: stored.version + 1, criteria: body.criteria };
    rubrics.set(id, next);
    return route.fulfill({ json: next });
  });
}

test("create: criteria taken over from another assignment are shown, can be edited, and are saved with version 0", async ({ page }) => {
  const rubrics = new Map([[SOURCE, { version: 4, criteria: [criterion("tema", "Tema rada"), criterion("izvori", "Izvori")] }]]);
  const puts: Parameters<typeof fakeServer>[2] = [];
  await fakeServer(page, rubrics, puts);
  await page.goto(`/aplikacija/nastavnik/zadatak/novi?kolegij=${course.id}`);
  await page.getByLabel("Naslov zadatka", { exact: true }).fill("Ogledni novi zadatak");
  await page.getByLabel("Otvaranje", { exact: true }).fill("10. 1. 2027. 10:00");
  await page.getByLabel("Rok", { exact: true }).fill("30. 1. 2027. 16:00");

  await page.locator("#zs-criteria").click();
  await page.getByRole("button", { name: take.action }).click();
  await page.getByLabel(take.assignment).selectOption({ label: `${course.name}: Ogledni referat` });
  await page.getByRole("button", { name: take.take }).click();
  await expect(page.getByText(take.taken(2))).toBeVisible();
  // Shown in the form before anything is saved, and editable.
  await expect(page.getByLabel("Naziv kriterija", { exact: true }).first()).toHaveValue("Tema rada");
  expect(puts).toHaveLength(0);
  await page.getByLabel("Naziv kriterija", { exact: true }).first().fill("Tema i cilj");

  await page.getByRole("button", { name: "Pregled i objava" }).click();
  await page.getByRole("button", { name: "Objavi zadatak", exact: true }).click();
  await expect(page).toHaveURL("/aplikacija/nastavnik/moji-kolegiji");
  expect(puts).toHaveLength(1);
  expect(puts[0]!.id).toBe(NEW_ID);
  expect(puts[0]!.body.expectedVersion).toBe(0);
  expect(puts[0]!.body.criteria.map((c) => c.title)).toEqual(["Tema i cilj", "Izvori"]);
});

test("edit: the page shows the stored rubric and its version, and saves a change with that version", async ({ page }) => {
  const rubrics = new Map([[EDITED, { version: 2, criteria: [criterion("tema", "Tema rada")] }]]);
  const puts: Parameters<typeof fakeServer>[2] = [];
  await fakeServer(page, rubrics, puts);
  await page.goto(`/aplikacija/nastavnik/zadatak/${EDITED}/uredi`);
  await page.locator("details[data-setting] > summary").filter({ hasText: "Kriteriji vrednovanja" }).click();
  await expect(page.getByText(live.version(2))).toBeVisible();
  const title = page.getByLabel("Naziv kriterija", { exact: true });
  await expect(title).toHaveValue("Tema rada");
  await title.fill("Tema rada, izmijenjeno");
  await page.getByRole("button", { name: live.save }).click();
  await expect(page.getByText(live.saved(3))).toBeVisible();
  await expect(page.getByText(live.version(3))).toBeVisible();
  expect(puts.map((p) => p.body.expectedVersion)).toEqual([2]);
  expect(rubrics.get(EDITED)!.criteria[0]!.title).toBe("Tema rada, izmijenjeno");
});

test("edit: a stale version gets a message and the server's rubric, never a silent overwrite", async ({ page }) => {
  const rubrics = new Map([[EDITED, { version: 2, criteria: [criterion("tema", "Tema rada")] }]]);
  const puts: Parameters<typeof fakeServer>[2] = [];
  await fakeServer(page, rubrics, puts);
  await page.goto(`/aplikacija/nastavnik/zadatak/${EDITED}/uredi`);
  await page.locator("details[data-setting] > summary").filter({ hasText: "Kriteriji vrednovanja" }).click();
  await expect(page.getByLabel("Naziv kriterija", { exact: true })).toHaveValue("Tema rada");
  // Someone else saves version 3 after this page read version 2.
  rubrics.set(EDITED, { version: 3, criteria: [criterion("tuda", "Tuđa izmjena")] });
  await page.getByLabel("Naziv kriterija", { exact: true }).fill("Moja izmjena");
  await page.getByRole("button", { name: live.save }).click();
  await expect(page.getByText(live.conflict)).toBeVisible();
  await expect(page.getByLabel("Naziv kriterija", { exact: true })).toHaveValue("Tuđa izmjena");
  await expect(page.getByText(live.version(3))).toBeVisible();
  expect(rubrics.get(EDITED)!.criteria[0]!.title).toBe("Tuđa izmjena");
});

test("edit: criteria are taken over from another assignment into the form and saved only on request", async ({ page }) => {
  const rubrics = new Map([
    [EDITED, { version: 1, criteria: [criterion("tema", "Tema rada")] }],
    [SOURCE, { version: 4, criteria: [criterion("izvori", "Izvori"), criterion("jezik", "Jezik")] }],
  ]);
  const puts: Parameters<typeof fakeServer>[2] = [];
  await fakeServer(page, rubrics, puts);
  await page.goto(`/aplikacija/nastavnik/zadatak/${EDITED}/uredi`);
  await page.locator("details[data-setting] > summary").filter({ hasText: "Kriteriji vrednovanja" }).click();
  await page.getByRole("button", { name: take.action }).click();
  const options = await page.getByLabel(take.assignment).locator("option").allTextContents();
  expect(options).not.toContain(`${course.name}: Ogledni seminar`);
  await page.getByLabel(take.assignment).selectOption({ label: `${course.name}: Ogledni referat` });
  await page.getByRole("button", { name: take.take }).click();
  await expect(page.getByLabel("Naziv kriterija", { exact: true })).toHaveCount(2);
  expect(puts).toHaveLength(0);
  await page.getByRole("button", { name: live.save }).click();
  await expect(page.getByText(live.saved(2))).toBeVisible();
  expect(puts.map((p) => p.body.expectedVersion)).toEqual([1]);
  expect(rubrics.get(EDITED)!.criteria.map((c) => c.id)).toEqual(["izvori", "jezik"]);
});

test("edit: a built-in template fills the form, can be edited and is saved only on request (OC-31)", async ({ page }) => {
  const rubrics = new Map<string, { version: number; criteria: Criterion[] }>();
  const puts: Parameters<typeof fakeServer>[2] = [];
  await fakeServer(page, rubrics, puts);
  await page.goto(`/aplikacija/nastavnik/zadatak/${EDITED}/uredi`);
  await page.locator("details[data-setting] > summary").filter({ hasText: "Kriteriji vrednovanja" }).click();
  await page.getByRole("button", { name: template.action }).click();
  await page.getByLabel(template.label).selectOption({ label: "Esej" });
  await page.getByText("Drukčija gledišta", { exact: true }).click();
  await expect(page.getByText("Tekst predstavlja i jedno drukčije gledište.")).toBeVisible();
  await page.getByRole("button", { name: template.take }).click();
  const titles = page.getByLabel("Naziv kriterija", { exact: true });
  await expect(titles).toHaveCount(6);
  await titles.first().fill("Teza eseja");
  expect(puts).toHaveLength(0);
  await page.getByRole("button", { name: live.save }).click();
  await expect(page.getByText(live.saved(1))).toBeVisible();
  expect(puts.map((p) => p.body.expectedVersion)).toEqual([0]);
  expect(rubrics.get(EDITED)!.criteria[0]).toMatchObject({ id: "esej-teza", title: "Teza eseja" });
});

test("the student reads the criteria of the assignment without points, sum or grade", async ({ page }) => {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "d".repeat(64), sessionTag: "f".repeat(64) }) }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: { courses: [{ id: course.id, name: "Ogledni kolegij", assignments: [
    { id: EDITED, title: "Ogledni seminar", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
  ] }] } }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [{ assignmentId: EDITED, workState: "in_progress" }] } }));
  await page.route(`**/api/v1/student/assignments/${EDITED}/rubric`, (route) => route.fulfill({ json: { version: 3, criteria: [criterion("tema", "Tema rada")] } }));
  await page.setViewportSize({ width: 1600, height: 1000 });
  await startWithEditorPanel(page);
  await page.goto(`/aplikacija/student/radni-prostor/${EDITED}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  // The criteria are the "Upute" view of the Pregled group (prototype right.js `pre [nacrt, upute]`).
  await page.getByRole("tab", { name: "Pregled" }).click();
  // The group opens on its first screen, where the row of views is folded under "Svi alati pregleda".
  await page.getByRole("button", { name: /^Svi alati pregleda/u }).click();
  await page.getByRole("button", { name: "Upute", exact: true }).click();
  const criteria = page.getByTestId("rubric-criteria");
  await expect(criteria).toContainText("Tema rada");
  await expect(page.getByTestId("rubric-criterion").getByRole("listitem")).toHaveCount(3);
  await expect(criteria).not.toContainText(/bod|%|zbroj|ocjen/i);
});

test("OC-34: on a phone „Idi na” closes the sheet of tools and shows the linked paragraph", async ({ page }) => {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "d".repeat(64), sessionTag: "f".repeat(64) }) }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: { courses: [{ id: course.id, name: "Ogledni kolegij", assignments: [
    { id: EDITED, title: "Ogledni seminar", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
  ] }] } }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [{ assignmentId: EDITED, workState: "in_progress" }] } }));
  await page.route(`**/api/v1/student/assignments/${EDITED}/rubric`, (route) => route.fulfill({ json: { version: 3, criteria: [criterion("tema", "Tema rada")] } }));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`/aplikacija/student/radni-prostor/${EDITED}`);
  const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await sheet.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Ciljni odlomak o temi.");
  for (let i = 1; i <= 25; i++) {
    await page.keyboard.press("Enter");
    await page.keyboard.insertText(`Ogledni redak ${i}.`);
  }
  const target = sheet.getByText("Ciljni odlomak o temi.");
  const openCriteria = async () => {
    const tab = page.getByRole("tab", { name: "Pregled" });
    if (!(await tab.isVisible())) await page.getByRole("button", { name: "Mentor", exact: true }).first().click();
    await tab.click();
    await page.getByRole("button", { name: /^Svi alati pregleda/u }).click();
    await page.getByRole("button", { name: "Upute", exact: true }).click();
  };
  // The cursor goes into the target, the criterion is linked, and the cursor moves away to the end of the text.
  await target.click();
  await openCriteria();
  await page.getByRole("button", { name: /Poveži s odlomkom/u }).click();
  await page.getByRole("button", { name: /^Idi na/u }).click();
  await expect(page.getByTestId("rubric-criteria")).toBeHidden();
  await expect(target).toBeInViewport();
});

test("the teacher marks levels on a work, without a number, sum or order", async ({ page }) => {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: { ...profile, roles: ["teacher"] } }));
  await page.route("**/api/v1/profile/interface-locale", (route) => route.fulfill({ json: { locale: null } }));
  await page.route("**/api/v1/teacher/access", (route) => route.fulfill({ json: { access: "allowed", scope: "a".repeat(64) } }));
  await page.route(`**/api/v1/teacher/works/${DOCUMENT}`, (route) => route.fulfill({ json: {
    documentId: DOCUMENT, studentId: "aaaaaaaa-0000-4000-8000-000000000001", studentName: "Ivana Ogledna", assignmentId: EDITED,
    state: "predano", prevDocumentId: null, nextDocumentId: null } }));
  await page.route(`**/api/v1/teacher/assignments/${EDITED}/rubric`, (route) => route.fulfill({ json: { version: 3, criteria: [criterion("tema", "Tema rada")] } }));
  await page.route(`**/api/v1/teacher/works/${DOCUMENT}/rubric`, (route) => route.fulfill({ json: { rubricVersion: 3, marks: [{ criterionId: "tema", level: 2, note: "Ogledna napomena." }] } }));
  const definitionPath = `/api/v1/teacher/works/${DOCUMENT}/rubric-publication/definition`;
  await page.route("**" + definitionPath, (route) =>
    route.fulfill({ status: 404, json: { code: "not_found" } }));
  const ordinaryWork = page.waitForResponse((response) =>
    response.request().method() === "GET" && new URL(response.url()).pathname === definitionPath && response.status() === 404);
  await page.goto(`/aplikacija/nastavnik/rad/${DOCUMENT}`);
  await ordinaryWork;
  await openWorkFolds(page);
  await expect(page.getByRole("region", { name: "Objava povratne informacije za vježbu" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Kriteriji ocjenjivanja" })).toBeVisible();
  await expect(page.getByText("Tema rada").first()).toBeVisible();
  // The stored mark (level 2, with its note) is shown as the server has it; no number, sum or order is named.
  await expect(page.getByLabel("Bilješka za kriterij Tema rada")).toHaveValue("Ogledna napomena.");
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(1);
  // Scoped to the rubric: the process view above it (N-06 timeline, origin share) legitimately shows its own percentages,
  // which are shares of the text's origin, not points; the rubric itself must name no number or sum.
  await expect(page.getByRole("region", { name: "Kriteriji ocjenjivanja" }).getByText(/\d+\s*(bod|%)|zbroj:/i)).toHaveCount(0);
});
