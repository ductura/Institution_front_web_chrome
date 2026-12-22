// FUN-ASISTENT-POVRATNA-WEB: teacher configuration only. The student editor
// and student feedback request remain outside this draft.
import { AI_PURPOSES } from "../../../src/components/teacher/assignment-create";
import { axe as checkAxe } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const K1 = "6c1d0e9f-8a7b-4c6d-9e5f-4a3b2c1d0e11";
const A1 = "6c1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c11";
const S1 = "6c2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c21";
const S2 = "6c2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c22";
const S3 = "6c2b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c23";
const TEACHER = "6c3b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c31";
const OTHER_TEACHER = "6c3b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c32";
const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

const VERSION = {
  assignmentId: A1, courseId: K1, versionNo: 2, title: "Ogledni seminar o obavijesti", instructions: "Upute za ogledni zadatak.",
  workType: "seminar_paper", opensAt: "2026-10-01T06:00:00.000Z", dueAt: "2099-12-15T22:59:00.000Z", aiPolicy: "partially_allowed",
  aiPurposes: [...AI_PURPOSES].reverse(), evidenceProfile: "basic", importAllowed: false, wordMin: 2000, wordMax: 2500,
};
const COURSE = {
  id: K1, name: "Ogledni kolegij obavijesti", academicYear: "2026/2027", aiPolicy: "partially_allowed",
  assignments: [{ id: A1, title: VERSION.title, workType: "seminar_paper", opensAt: VERSION.opensAt, dueAt: VERSION.dueAt, currentVersion: 2, enrolledStudents: 3 }],
};
const student = (studentId: string, givenName: string) => ({
  studentId, givenName, familyName: "Oglednić", groupName: "Grupa 1", submitted: false, requestedMinute: null, afterDeadline: null, evidenceRecord: null,
});
const EXTENSIONS = [
  { id: "6c4b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c41", scope: "one", studentId: S2, previousDueAt: "2099-12-15T22:59:00.000Z",
    dueAt: "2099-12-20T22:59:00.000Z", reasonId: "technical", createdBy: TEACHER, createdAt: "2026-11-20T08:00:00.000Z" },
  { id: "6c4b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c42", scope: "all", studentId: null, previousDueAt: "2099-12-20T22:59:00.000Z",
    dueAt: "2099-12-22T22:59:00.000Z", reasonId: null, createdBy: OTHER_TEACHER, createdAt: "2026-11-21T08:00:00.000Z" },
];

async function teacher(page: Page, version: Record<string, unknown> = VERSION) {
  await page.route("**/api/v1/me", (route) => route.fulfill(json(me({
    roles: ["teacher"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" },
  }))));
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill(json({ courses: [COURSE] })));
  await page.route(`**/api/v1/institution/assignments/${A1}`, (route) => route.request().method() === "GET" ? route.fulfill(json(version)) : route.fallback());
  await page.route(`**/api/v1/teacher/assignments/${A1}/overview`, (route) => route.fulfill(json({
    students: [student(S1, "Ana"), student(S2, "Iva"), student(S3, "Luka")],
  })));
  await page.route(`**/api/v1/teacher/assignments/${A1}/deadline-extensions`, (route) => route.request().method() === "GET"
    ? route.fulfill(json({ extensions: EXTENSIONS })) : route.fallback());
}

test("the teacher can switch practice feedback on and off in assignment editing", async ({ page }) => {
  await teacher(page, { ...VERSION, isPractice: true });
  let enabled = false;
  const writes: unknown[] = [];
  await page.route(`**/api/v1/teacher/assignments/${A1}/practice-feedback`, (route) => {
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as { enabled: boolean };
      writes.push(body);
      enabled = body.enabled;
    }
    return route.fulfill({ json: { enabled } });
  });
  await page.goto(`/aplikacija/nastavnik/zadatak/${A1}/uredi`);
  await page.locator("details[data-setting] > summary").filter({ hasText: "Obavijest studentima" }).click();
  const box = page.getByRole("checkbox", { name: "Dopusti povratnu informaciju Asistenta" });
  const save = page.getByRole("button", { name: "Spremi postavku povratne informacije" });
  const saved = page.getByText("Postavka je spremljena na poslužitelju.", { exact: true });
  await expect(box).toBeVisible();
  await expect(box).not.toBeChecked();
  await expect(save).toBeDisabled();
  await box.check();
  await save.click();
  await expect(saved).toBeVisible();
  await expect(save).toBeDisabled();
  await page.reload();
  await page.locator("details[data-setting] > summary").filter({ hasText: "Obavijest studentima" }).click();
  await expect(box).toBeChecked();
  await box.uncheck();
  await save.click();
  await expect(saved).toBeVisible();
  await expect(save).toBeDisabled();
  await page.reload();
  await page.locator("details[data-setting] > summary").filter({ hasText: "Obavijest studentima" }).click();
  await expect(box).toBeVisible();
  await expect(box).not.toBeChecked();
  expect(writes).toEqual([{ enabled: true }, { enabled: false }]);
  await checkAxe(page, test.info(), "practice-feedback-teacher");
});

test("ordinary assignments have no practice feedback configuration", async ({ page }) => {
  await teacher(page, { ...VERSION, isPractice: false });
  let requests = 0;
  await page.route("**/api/v1/teacher/assignments/" + A1 + "/practice-feedback", (route) => {
    requests += 1;
    return route.fulfill({ json: { enabled: false } });
  });
  await page.goto("/aplikacija/nastavnik/zadatak/" + A1 + "/uredi");
  await page.locator("details[data-setting] > summary").filter({ hasText: "Obavijest studentima" }).click();
  await expect(page.getByRole("region", { name: "Ovako će student vidjeti obavijest" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Dopusti povratnu informaciju Asistenta" })).toHaveCount(0);
  expect(requests).toBe(0);
});
