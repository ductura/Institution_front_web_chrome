import { readFileSync } from "node:fs";

import { setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { openWorkFolds } from "./fixtures/folds";
import { exercisePublicationHr as teacher } from "../src/host/teacher/work/rubric/messages.hr";
import { publishedExerciseRubricHr as student } from "../src/host/student/rubric/messages.hr";
import { workMilestonesMessages as stages } from "../src/host/teacher/work-milestones/messages.hr";
import { clickBarTool } from "./fixtures/bar-tool";
import { me } from "./fixtures/me";
import { submitted, submittedWork } from "./fixtures/submitted-work";

const ASSIGNMENT = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c5a";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d5a";
const DOCUMENT = "dokument-izmisljene-vjezbe-1";
const definitionPath = "/rubric-publication/definition";
const DUE = "2099-12-15T22:59:00.000Z";
const NOTE = "Ogledna privatna bilješka.";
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
const receiptKeys = vectors.find(({ route, name }) => route === "evidence.open.post" && name === "opened")?.response?.body?.receiptKeys;

// The answer names the publication only, never the submission the request was bound to.
const answered = ({ expectedSubmissionId: _bound, ...publication }: Record<string, unknown>) => publication;

async function teacherRoutes(page: Page, isPractice: boolean) {
  await page.route("**/api/v1/teacher/works/*", (route) => route.fulfill({ json: {
    documentId: new URL(route.request().url()).pathname.split("/").at(-1), studentId: "aaaaaaaa-0000-4000-8000-000000000001", studentName: "Ivana Ogledna",
    assignmentId: submitted.assignmentId, state: "predano", prevDocumentId: null, nextDocumentId: null,
  } }));
  await submittedWork(page);
  await page.route("**/api/v1/institution/assignments/" + submitted.assignmentId, (route) => route.fulfill({ json: {
    assignmentId: submitted.assignmentId, courseId: COURSE, versionNo: 2, title: "Ogledna vježba",
    instructions: "Ogledna uputa za vježbu.", workType: "seminar_paper",
    opensAt: "2026-10-01T06:00:00.000Z", dueAt: DUE, isPractice,
    aiPolicy: "prohibited", aiPurposes: [], evidenceProfile: "basic", importAllowed: false, wordMin: null, wordMax: null,
  } }));
  await page.route("**/api/v1/teacher/works/" + submitted.documentId + "/rubric", (route) => route.fulfill({ json: {
    rubricVersion: 3, marks: [{ criterionId: "tema", level: 2, note: NOTE }],
  } }));
}

test("nastavnik izričito objavljuje odabranu razinu i zasebnu poruku", async ({ page }) => {
  await teacherRoutes(page, true);
  let version = 3;
  const sent: unknown[] = [];
  await page.route("**/api/v1/teacher/assignments/" + submitted.assignmentId + "/rubric", (route) =>
    route.fulfill({ json: { version, criteria } }));
  await page.route("**/api/v1/teacher/works/" + submitted.documentId + definitionPath, (route) =>
    route.fulfill({ json: { version, criteria } }));
  await page.route("**/api/v1/teacher/works/" + submitted.documentId + "/rubric-publication", async (route) => {
    expect(route.request().method()).toBe("PUT");
    const body = route.request().postDataJSON();
    sent.push(body);
    if (sent.length === 1) {
      version = 4;
      await route.fulfill({ status: 409, json: { code: "conflict" } });
    } else {
      await route.fulfill({ json: { ...answered(body), publishedAt } });
    }
  });
  await page.goto("/aplikacija/nastavnik/rad/" + submitted.documentId);
  await openWorkFolds(page);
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
  await page.getByRole("dialog").getByRole("button", { name: teacher.confirmSend }).click();
  await expect(form.getByText(teacher.conflict)).toBeVisible();
  await expect(button).toBeDisabled();
  await form.getByRole("button", { name: teacher.retry }).click();
  await expect(feedback).toHaveValue(FEEDBACK);
  await expect(form.getByRole("radio", { name: teacher.skip })).toBeChecked();
  await level.check();
  await button.click();
  await page.getByRole("dialog").getByRole("button", { name: teacher.confirmSend }).click();
  await expect(form.getByText(teacher.published)).toBeVisible();
  expect(sent).toEqual([
    { rubricVersion: 3, selectedLevels, feedback: FEEDBACK, expectedSubmissionId: submitted.submissionId },
    { rubricVersion: 4, selectedLevels, feedback: FEEDBACK, expectedSubmissionId: submitted.submissionId },
  ]);
});

/** A confirmation stands in the middle of the window, no taller than its content needs. */
async function expectCentred(page: Page) {
  const box = await page.locator("dialog[open]").evaluate((dialog) => {
    const { left, right, top, bottom, height } = dialog.getBoundingClientRect();
    const inner = Math.max(...[...dialog.children].map((child) => child.getBoundingClientRect().bottom));
    return { across: Math.abs(left - (innerWidth - right)), down: Math.abs(top - (innerHeight - bottom)), slack: bottom - inner, height };
  });
  expect(box.across).toBeLessThanOrEqual(2);
  expect(box.down).toBeLessThanOrEqual(2);
  expect(box.slack).toBeLessThan(48);
  expect(box.height).toBeLessThan(500);
}

// Below 760 px the work opens as the mobile review, where a dialog fills the screen on purpose.
for (const width of [1440, 1050]) test(`potvrde objave i etape stoje u sredini prozora (${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" }); // The entrance moves the dialog a few pixels.
  await teacherRoutes(page, true);
  await page.route("**/api/v1/teacher/works/" + submitted.documentId + definitionPath, (route) => route.fulfill({ json: { version: 3, criteria } }));
  const stage = { id: "00000000-0000-4000-8000-000000000103", title: "Ogledni nacrt", description: "", dueAt: DUE };
  await page.route("**/api/v1/**/milestones", (route) => route.fulfill({ json: { milestones: [{ ...stage, state: "open" }] } }));
  await page.route("**/api/v1/**/milestone-states", (route) => route.fulfill({ json: { milestones: [{
    ...stage, state: "submitted", everSubmitted: true, submittedRevisionId: 1, submittedAt: "2026-10-18T10:00:00.000Z",
    revisionComment: null, revisionDueAt: null, revisionRequestedAt: null, approvedAt: null, approvalMessage: null,
  }] } }));
  await page.goto("/aplikacija/nastavnik/rad/" + submitted.documentId);
  // Up to 1050 px the tools of a submitted work stand in a drawer, which the teacher opens first.
  if (width <= 1050) await page.getByRole("button", { name: "Sadržaj i alati" }).click();
  await openWorkFolds(page);

  const form = page.getByRole("region", { name: teacher.heading });
  await form.getByLabel(teacher.feedback).fill(FEEDBACK);
  await form.getByRole("button", { name: teacher.publish }).click();
  await expectCentred(page);
  await page.getByRole("dialog").getByRole("button", { name: teacher.cancel }).click();

  for (const [open, title] of [
    [stages.approveFor(stage.title), stages.approveTitle(stage.title)],
    [stages.askRevisionFor(stage.title), stages.revisionTitle(stage.title)],
    [stages.changeFor(stage.title), stages.dialogTitle(stage.title)],
  ] as const) {
    await page.getByRole("button", { name: open }).click();
    const dialog = page.getByRole("dialog", { name: title });
    await expect(dialog).toBeVisible();
    await expectCentred(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  }
});

test("običan zadatak nema objavu i za nju se poslužitelj ne pita", async ({ page }) => {
  await teacherRoutes(page, false);
  await page.route("**/api/v1/teacher/assignments/" + submitted.assignmentId + "/rubric", (route) =>
    route.fulfill({ json: { version: 3, criteria } }));
  const asked: string[] = [];
  page.on("request", (request) => { if (request.url().endsWith(definitionPath)) asked.push(request.url()); });
  await page.goto("/aplikacija/nastavnik/rad/" + submitted.documentId);
  await openWorkFolds(page);
  await expect(page.getByLabel("Bilješka za kriterij Tema vježbe")).toHaveValue(NOTE);
  await expect(page.getByRole("region", { name: teacher.heading })).toHaveCount(0);
  expect(asked).toEqual([]);
});

test("privremenu grešku kriterija vježbe moguće je ponovno provjeriti", async ({ page }) => {
  await teacherRoutes(page, true);
  await page.route("**/api/v1/teacher/assignments/" + submitted.assignmentId + "/rubric", (route) =>
    route.fulfill({ json: { version: 3, criteria } }));
  let status = 503;
  await page.route("**/api/v1/teacher/works/" + submitted.documentId + definitionPath, (route) =>
    route.fulfill({ status, json: { code: status === 404 ? "not_found" : "unavailable" } }));
  await page.goto("/aplikacija/nastavnik/rad/" + submitted.documentId);
  await openWorkFolds(page);
  const form = page.getByRole("region", { name: teacher.heading });
  await expect(form.getByText(teacher.unavailable.replace(/ Pokušajte ponovno\.$/, ""))).toBeVisible();
  expect(await form.getByRole("button", { name: teacher.publish }).count()).toBe(0);
  status = 404;
  const retried = expectDefinitionResponse(page, submitted.documentId, 404);
  await form.getByRole("button", { name: teacher.retry }).click();
  await retried;
  await expect(form).toHaveCount(0);
});

function expectDefinitionResponse(page: Page, documentId: string, status: number) {
  return page.waitForResponse(response => response.request().method() === "GET"
    && new URL(response.url()).pathname === "/api/v1/teacher/works/" + documentId + definitionPath
    && response.status() === status);
}

test("nastavnik seminarske grupe objavljuje za rad iz svoje grupe", async ({ page }) => {
  await teacherRoutes(page, true);
  await page.route("**/api/v1/institution/assignments/" + submitted.assignmentId, (route) =>
    route.fulfill({ status: 404, json: { code: "not_found" } }));
  await page.route("**/api/v1/teacher/assignments/" + submitted.assignmentId + "/rubric", (route) =>
    route.fulfill({ status: 404, json: { code: "not_found" } }));
  const outside = "dokument-izmisljene-druge-grupe";
  await page.route("**/api/v1/teacher/works/*" + definitionPath, (route) => {
    const path = new URL(route.request().url()).pathname;
    expect(route.request().method()).toBe("GET");
    return path === "/api/v1/teacher/works/" + submitted.documentId + definitionPath
      ? route.fulfill({ json: { version: 3, criteria } })
      : route.fulfill({ status: 404, json: { code: "not_found" } });
  });
  const sent: { path: string; body: unknown }[] = [];
  await page.route("**/api/v1/teacher/works/*/rubric-publication", async (route) => {
    expect(route.request().method()).toBe("PUT");
    const path = new URL(route.request().url()).pathname;
    const body = route.request().postDataJSON();
    sent.push({ path, body });
    await route.fulfill({ json: { ...answered(body), publishedAt } });
  });

  await page.goto("/aplikacija/nastavnik/rad/" + submitted.documentId);
  await openWorkFolds(page);
  const form = page.getByRole("region", { name: teacher.heading });
  await expect(form.getByRole("radio", { name: teacher.skip })).toBeChecked();
  const feedback = form.getByLabel(teacher.feedback);
  await expect(feedback).toHaveValue("");
  await expect(form.getByText(NOTE, { exact: true })).toHaveCount(0);
  const publish = form.getByRole("button", { name: teacher.publish });
  await expect(publish).toBeDisabled();
  await form.getByRole("radio", { name: /^Početna razina/ }).check();
  await feedback.fill(FEEDBACK);
  await publish.click();
  await page.getByRole("dialog").getByRole("button", { name: teacher.confirmSend }).click();
  await expect(form.getByText(teacher.published)).toBeVisible();

  const denied = expectDefinitionResponse(page, outside, 404);
  await page.goto("/aplikacija/nastavnik/rad/" + outside);
  await denied;
  await expect(form).toHaveCount(0);
  expect(sent).toEqual([{
    path: "/api/v1/teacher/works/" + submitted.documentId + "/rubric-publication",
    body: { rubricVersion: 3, selectedLevels, feedback: FEEDBACK, expectedSubmissionId: submitted.submissionId },
  }]);
});

async function studentRoutes(page: Page, workKind: "text" | "spreadsheet" | "slides",
  assignmentId = ASSIGNMENT, workState: "in_progress" | "submitted" = "in_progress") {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: me({
    roles: ["student"], institution: { displayName: "Ogledni fakultet" },
    journalScope: "d".repeat(64), sessionTag: "f".repeat(64),
  }) }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: { courses: [{
    id: COURSE, name: "Ogledni kolegij", assignments: [{
      id: assignmentId, title: "Ogledni rad", dueAt: DUE, noticeFirst: false,
      documentKind: workKind === "slides" ? "slides" : "text", workKind,
    }],
  }] } }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId, workState }] },
  }));
}

async function sheetRoutes(page: Page) {
  await studentRoutes(page, "spreadsheet");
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
  await page.goto("/aplikacija/student/radni-prostor/" + ASSIGNMENT);
  await expect(page.getByText(student.unavailable.replace(/ Pokušajte ponovno\.$/, ""), { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: student.heading })).toHaveCount(0);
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
  const regular = page.waitForResponse(response => response.url().endsWith("/" + DOCUMENT + "/rubric-publication")
    && response.status() === 404);
  await page.reload();
  await regular;
  await expect(page.getByRole("heading", { name: student.heading })).toHaveCount(0);
  await expect(page.getByText(student.empty, { exact: true })).toHaveCount(0);
  await expect(page.getByText(FEEDBACK, { exact: true })).toHaveCount(0);
  expect(paths).toEqual(Array(4).fill("/api/v1/works/" + DOCUMENT + "/rubric-publication"));
});

test("student vidi objavljenu povratnu informaciju uz upute tekstualnog rada", async ({ page }) => {
  await studentRoutes(page, "text");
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
  await page.goto("/aplikacija/student/radni-prostor/" + ASSIGNMENT);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: "Prva rečenica" }).click();
  await expect(page.getByRole("heading", { name: student.heading })).toBeVisible();
  await expect(page.getByText(FEEDBACK, { exact: true })).toBeVisible();
  await expect(page.getByText(NOTE, { exact: true })).toHaveCount(0);
  expect(reads).toBeGreaterThan(0);
});

test("student vidi povratnu informaciju za prezentaciju bez zastavice u popisu zadataka", async ({ page }) => {
  await studentRoutes(page, "slides");
  const document = '{"documentKind":"slides","schemaVersion":1,"slides":[{"blocks":[],"id":"00000000-0000-4000-8000-000000000000","layout":"titleContent"}]}';
  await page.route("**/api/v1/evidence/open", (route) => route.fulfill({ json: {
    status: "opened", documentId: DOCUMENT, evidenceProfileId: "standard-v1", currentRevision: 0,
    documentHash: "f593200307d93c988cc050521ab02853510a424d59763d575de83fda1cf8a0d8",
    headSegmentHash: null, lastSequenceTo: 0, document: Buffer.from(document).toString("base64"), receiptKeys,
    submitted: false, lastSignedAt: null, documentKind: "slides", workKind: "slides", slidesSchemaVersion: 1,
  } }));
  await page.route("**/api/v1/works/" + DOCUMENT + "/rubric-publication", (route) =>
    route.fulfill({ json: { publication: { rubricVersion: 3, selectedLevels, feedback: FEEDBACK, criteria, publishedAt } } }));
  await page.goto("/aplikacija/student/radni-prostor/" + ASSIGNMENT);
  await expect(page.getByLabel("Uređivač slajdova").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(FEEDBACK, { exact: true })).toBeVisible();
});

for (const width of [1280, 400]) test(`student čita povratnu informaciju za dokument iz potvrde predaje (${width}px)`, async ({ page }) => {
  const confirmedAssignment = "00000000-0000-4000-8000-0000000000a1";
  const confirmedDocument = "izmisljeni-rad-predaje-0001";
  const receipt = vectors.find(({ route, name }) => route === "student.submission.get" && name === "potvrdeno")?.response?.body;
  expect(receipt).toBeDefined();
  await studentRoutes(page, "text", confirmedAssignment, "submitted");
  await page.route("**/api/v1/student/assignments/" + confirmedAssignment + "/submission", (route) =>
    route.fulfill({ json: receipt }));
  await page.route("**/api/v1/works/" + confirmedDocument + "/rubric-publication", (route) =>
    route.fulfill({ json: { publication: { rubricVersion: 3, selectedLevels, feedback: FEEDBACK, criteria, publishedAt } } }));
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/aplikacija/student/radni-prostor/" + confirmedAssignment);
  // The submitted work keeps published feedback in the window "Uz predaju" of its menu, at both widths.
  await page.locator("#mast").getByRole("button", { name: "Ductura, izbornik" }).click();
  await page.getByRole("button", { name: /^Uz predaju/ }).click();
  await expect(page.getByRole("heading", { name: student.heading })).toBeVisible();
  await expect(page.getByText(FEEDBACK, { exact: true })).toBeVisible();
});

const defaultCopy = {
  hr: { teacher: teacher.heading, student: student.heading, criterion: "Tema, cilj i istraživačko pitanje", level: "treba doraditi" },
  en: { teacher: "Publish practice feedback", student: "Practice feedback", criterion: "Topic, aim and research question", level: "Needs work" },
} as const;

for (const locale of ["hr", "en"] as const) {
  const copy = defaultCopy[locale];
  test("jezik nastavničke objave i ugrađenih razina " + locale, async ({ page }) => {
    await teacherRoutes(page, true);
    await page.route("**/api/v1/profile/interface-locale", (route) => route.fulfill({ json: { locale } }));
    await page.route("**/api/v1/teacher/works/" + submitted.documentId + definitionPath, (route) =>
      route.fulfill({ json: { version: 0, criteria: [] } }));
    await page.goto("/aplikacija/nastavnik/rad/" + submitted.documentId);
    await openWorkFolds(page);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    const form = page.getByRole("region", { name: copy.teacher, exact: true });
    const first = form.getByRole("group", { name: copy.criterion, exact: true });
    await expect(first.getByRole("radio", { name: copy.level, exact: true })).toBeVisible();
  });

  test("jezik studentske objave i kontrast bijelog lista u tamnoj ljusci " + locale, async ({ page }) => {
    await sheetRoutes(page);
    await page.route("**/api/v1/profile/interface-locale", (route) => route.fulfill({ json: { locale } }));
    await page.route("**/api/v1/works/" + DOCUMENT + "/rubric-publication", (route) =>
      route.fulfill({ json: { publication: {
        rubricVersion: 0, criteria: null, selectedLevels: [{ criterionId: "topic", level: 0 }],
        feedback: FEEDBACK, publishedAt,
      } } }));
    await page.goto("/aplikacija/student/radni-prostor/" + ASSIGNMENT);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    const card = page.getByRole("region", { name: copy.student, exact: true });
    await expect(card.getByText(copy.criterion, { exact: true })).toBeVisible();
    await expect(card.getByText(copy.level, { exact: true })).toBeVisible();
    await expect(card.getByText(FEEDBACK, { exact: true })).toBeVisible();

    for (const width of [400, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await setTheme(page, "dark");
      await expect(card.locator("xpath=ancestor::*[@data-sheet-theme][1]")).toHaveAttribute("data-sheet-theme", "light");
      const contrast = await card.evaluate((element) => {
        const luminance = (color: string) => {
          const values = color.match(/^rgb\((\d+), (\d+), (\d+)\)$/u)?.slice(1).map(Number);
          if (values === undefined) throw new Error("Opaque RGB expected: " + color);
          const linear = values.map(component => component / 255)
            .map(component => component <= 0.04045 ? component / 12.92 : ((component + 0.055) / 1.055) ** 2.4);
          const [red, green, blue] = linear as [number, number, number];
          return red * 0.2126 + green * 0.7152 + blue * 0.0722;
        };
        const { backgroundColor, color } = getComputedStyle(element);
        const background = luminance(backgroundColor);
        const ink = luminance(color);
        return (Math.max(ink, background) + 0.05) / (Math.min(ink, background) + 0.05);
      });
      expect(contrast, "contrast at " + width + " px").toBeGreaterThanOrEqual(4.5);
    }
  });
}
