import { readFileSync } from "node:fs";

import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { exercisePublicationHr as teacher } from "../src/host/teacher/work/rubric/messages.hr";
import { publishedExerciseRubricHr as student } from "../src/host/student/rubric/messages.hr";

const ASSIGNMENT = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c5a";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d5a";
const DOCUMENT = "dokument-izmisljene-vjezbe-1";
const DUE = "2099-12-15T22:59:00.000Z";
const NOTE = "Izmišljena privatna bilješka.";
const FEEDBACK = "Dopuni opis svojeg postupka.";
const criteria = [{
  id: "tema", title: "Tema vježbe", levels: [
    { label: "Početna razina", descriptor: "Početni opis." },
    { label: "Razvijena razina", descriptor: "Razvijeni opis." },
    { label: "Cjelovita razina", descriptor: "Cjeloviti opis." },
  ],
}];
const selectedLevels = [{ criterionId: "tema", level: 0 }];
const publishedAt = "2026-10-28T11:00:00.000Z";

type Vector = { route: string; name: string; response?: { body?: Record<string, unknown> } };
const vectors = JSON.parse(readFileSync(new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as Vector[];
const teacherProfile = vectors.find(({ route, name }) => route === "profile.me.get" && name === "teacher-without-name")?.response?.body;
const receiptKeys = vectors.find(({ route, name }) => route === "evidence.open.post" && name === "opened")?.response?.body?.receiptKeys;

async function teacherRoutes(page: Page, isPractice: boolean) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: { ...teacherProfile, roles: ["teacher"] } }));
  await page.route("**/api/v1/profile/interface-locale", (route) => route.fulfill({ json: { locale: null } }));
  await page.route("**/api/v1/teacher/access", (route) => route.fulfill({ json: { access: "allowed", scope: "a".repeat(64) } }));
  await page.route("**/api/v1/teacher/works/" + DOCUMENT, (route) => route.fulfill({ json: {
    documentId: DOCUMENT, studentId: "aaaaaaaa-0000-4000-8000-000000000001", studentName: "Ivana Izmišljena",
    assignmentId: ASSIGNMENT, state: "predano", prevDocumentId: null, nextDocumentId: null,
  } }));
  await page.route("**/api/v1/institution/assignments/" + ASSIGNMENT, (route) => route.fulfill({ json: {
    assignmentId: ASSIGNMENT, courseId: COURSE, versionNo: 2, title: "Izmišljena vježba",
    instructions: "Izmišljena uputa za vježbu.", workType: "seminar_paper",
    opensAt: "2026-10-01T06:00:00.000Z", dueAt: DUE, isPractice,
    aiPolicy: "prohibited", aiPurposes: [], evidenceProfile: "basic", importAllowed: false, wordMin: null, wordMax: null,
  } }));
  await page.route("**/api/v1/teacher/works/" + DOCUMENT + "/rubric", (route) => route.fulfill({ json: {
    rubricVersion: 3, marks: [{ criterionId: "tema", level: 2, note: NOTE }],
  } }));
}

test("nastavnik izričito objavljuje odabranu razinu i zasebnu poruku", async ({ page }) => {
  await teacherRoutes(page, true);
  let version = 3;
  const sent: unknown[] = [];
  await page.route("**/api/v1/teacher/assignments/" + ASSIGNMENT + "/rubric", (route) =>
    route.fulfill({ json: { version, criteria } }));
  await page.route("**/api/v1/teacher/works/" + DOCUMENT + "/rubric-publication", async (route) => {
    expect(route.request().method()).toBe("PUT");
    const body = route.request().postDataJSON();
    sent.push(body);
    if (sent.length === 1) {
      version = 4;
      await route.fulfill({ status: 409, json: { code: "conflict" } });
    } else {
      await route.fulfill({ json: { ...body, publishedAt } });
    }
  });
  await page.goto("/aplikacija/nastavnik/rad/" + DOCUMENT);
  await expect(page.getByLabel("Bilješka za kriterij Tema vježbe")).toHaveValue(NOTE);
  const form = page.getByRole("region", { name: teacher.heading });
  const button = form.getByRole("button", { name: teacher.publish });
  const feedback = form.getByLabel(teacher.feedback);
  const level = form.getByRole("radio", { name: /^Početna razina/ });
  await expect(form.getByRole("radio", { name: teacher.skip })).toBeChecked();
  await expect(feedback).toHaveValue("");
  await expect(button).toBeDisabled();

  await level.check();
  await feedback.fill(FEEDBACK);
  await button.click();
  await expect(form.getByText(teacher.conflict)).toBeVisible();
  await expect(button).toBeDisabled();
  await form.getByRole("button", { name: teacher.retry }).click();
  await expect(feedback).toHaveValue(FEEDBACK);
  await expect(form.getByRole("radio", { name: teacher.skip })).toBeChecked();
  await level.check();
  await button.click();
  await expect(form.getByText(teacher.published)).toBeVisible();
  expect(sent).toEqual([
    { rubricVersion: 3, selectedLevels, feedback: FEEDBACK },
    { rubricVersion: 4, selectedLevels, feedback: FEEDBACK },
  ]);
});

test("običan zadatak nema objavu, a vježba bez dopuštenih kriterija nema gumb", async ({ page }) => {
  await teacherRoutes(page, false);
  await page.route("**/api/v1/teacher/assignments/" + ASSIGNMENT + "/rubric", (route) =>
    route.fulfill({ json: { version: 3, criteria } }));
  await page.goto("/aplikacija/nastavnik/rad/" + DOCUMENT);
  await expect(page.getByLabel("Bilješka za kriterij Tema vježbe")).toHaveValue(NOTE);
  await expect(page.getByRole("region", { name: teacher.heading })).toHaveCount(0);

  await teacherRoutes(page, true);
  await page.route("**/api/v1/teacher/assignments/" + ASSIGNMENT + "/rubric", (route) =>
    route.fulfill({ status: 404, json: { code: "not_found" } }));
  await page.reload();
  await expect(page.getByText(teacher.definitionDenied)).toBeVisible();
  await expect(page.getByRole("button", { name: teacher.publish })).toHaveCount(0);
});

async function studentRoutes(page: Page, isPractice: boolean, workKind: "text" | "spreadsheet") {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: {
    role: "student", institution: { displayName: "Izmišljeni fakultet" },
    journalScope: "d".repeat(64), sessionTag: "izmisljena-oznaka-prijave-vjezba",
  } }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: { courses: [{
    id: COURSE, name: "Izmišljeni kolegij", assignments: [{
      id: ASSIGNMENT, title: "Izmišljena tablica troškova", dueAt: DUE, noticeFirst: false,
      documentKind: "text", workKind, isPractice,
    }],
  }] } }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ASSIGNMENT, workState: "in_progress" }] },
  }));
}

async function sheetRoutes(page: Page) {
  await studentRoutes(page, true, "spreadsheet");
  const document = '{"kind":"spreadsheet","schemaVersion":1,"sheets":[{"cells":{},"columns":10,"id":"00000000-0000-4000-8000-000000000000","name":"List1","rows":100}]}';
  await page.route("**/api/v1/evidence/open", (route) => route.fulfill({ json: {
    status: "opened", documentId: DOCUMENT, evidenceProfileId: "standard-v1", currentRevision: 0,
    documentHash: "70f7ffa27faf9f771316120c2b2f94e351aed32af3b94177d4c85ff56b0066e4",
    headSegmentHash: null, lastSequenceTo: 0, document: Buffer.from(document).toString("base64"), receiptKeys,
    submitted: false, lastSignedAt: null, documentKind: "text", workKind: "spreadsheet",
  } }));
}

test("student provjerava objavu po identifikatoru rada, uz ponovni pokušaj i prazno stanje", async ({ page }) => {
  await sheetRoutes(page);
  const paths: string[] = [];
  let state: "unavailable" | "ready" | "empty" | "outside" = "unavailable";
  await page.route("**/api/v1/works/*/rubric-publication", (route) => {
    expect(route.request().method()).toBe("GET");
    paths.push(new URL(route.request().url()).pathname);
    if (state === "unavailable") return route.fulfill({ status: 503, json: { code: "temporarily_unavailable" } });
    if (state === "outside") return route.fulfill({ status: 404, json: { code: "not_found" } });
    return route.fulfill({ json: {
      publication: state === "empty" ? null : { rubricVersion: 3, selectedLevels, feedback: FEEDBACK, publishedAt, criteria },
    } });
  });
  await page.goto("/aplikacija/rad/" + ASSIGNMENT);
  await expect(page.getByText(student.unavailable, { exact: true })).toBeVisible();
  state = "ready";
  await page.getByRole("button", { name: student.retry, exact: true }).click();
  await expect(page.getByText("Početna razina — Početni opis.", { exact: true })).toBeVisible();
  await expect(page.getByText(FEEDBACK, { exact: true })).toBeVisible();
  await expect(page.getByText("Cjelovita razina — Cjeloviti opis.", { exact: true })).toHaveCount(0);
  await expect(page.getByText(NOTE, { exact: true })).toHaveCount(0);
  state = "empty";
  await page.reload();
  await expect(page.getByText(student.empty, { exact: true })).toBeVisible();
  await expect(page.getByText(FEEDBACK, { exact: true })).toHaveCount(0);
  state = "outside";
  await page.reload();
  await expect(page.getByText(student.gone, { exact: true })).toBeVisible();
  await expect(page.getByText(FEEDBACK, { exact: true })).toHaveCount(0);
  expect(paths).toEqual(Array(4).fill("/api/v1/works/" + DOCUMENT + "/rubric-publication"));
});

test("student vidi objavljenu povratnu informaciju uz upute tekstualnog rada", async ({ page }) => {
  await studentRoutes(page, true, "text");
  const opening = vectors.find(({ route, name }) => route === "evidence.open.post" && name === "opened")?.response?.body;
  expect(opening).toBeDefined();
  await page.route("**/api/v1/evidence/open", (route) =>
    route.fulfill({ json: { ...opening, documentId: DOCUMENT } }));
  let reads = 0;
  await page.route("**/api/v1/works/" + DOCUMENT + "/rubric-publication", (route) => {
    reads++;
    return route.fulfill({ json: { publication: { rubricVersion: 3, selectedLevels: [], feedback: FEEDBACK, criteria, publishedAt } } });
  });
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/aplikacija/rad/" + ASSIGNMENT);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await page.locator('[data-editor-chrome] button[data-tool="view"]').click();
  await page.getByRole("menuitem", { name: "Prva rečenica" }).click();
  await expect(page.getByRole("heading", { name: student.heading })).toBeVisible();
  await expect(page.getByText(FEEDBACK, { exact: true })).toBeVisible();
  await expect(page.getByText(NOTE, { exact: true })).toHaveCount(0);
  expect(reads).toBeGreaterThan(0);
});
