// NF-N-OBRAZ-WEB: the teacher's publication to the student. On one work: the private note stays apart, the levels the
// student sees are ticked, the dialog says what the student will see, and "Objavljeno [datum]" shows only after the
// server's answer. On the submissions page: the state of each work and "Objavi pripremljeno" over the selection.
// Fake API, invented people, keyboard only where it counts, axe against WCAG A and AA.
import AxeBuilder from "@axe-core/playwright";

import { BLOCKING, WCAG_TAGS } from "./a11y/check";
import { fakeServer } from "./a11y/fake-server";
import { expect, test, type Page } from "./fixtures/test";
import { openWorkFolds } from "./fixtures/folds";
import { submitted, submittedWork } from "./fixtures/submitted-work";

const ASSIGNMENT = "a5000000-0000-4000-8000-000000000001";
const ANA = "b6000000-0000-4000-8000-000000000001";
const SIME = "b6000000-0000-4000-8000-000000000002";
const DOCUMENT = "izmisljeni-rad-ana";
const ANA_SUBMISSION = "d7000000-0000-4000-8000-000000000001";
const SIME_SUBMISSION = "d7000000-0000-4000-8000-000000000002";
const PUBLISHED_AT = "2026-12-13T10:00:00.000Z";
const NOTE = "Ogledna privatna bilješka.";
const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const levels = [{ label: "Početna", descriptor: "" }, { label: "Razvijena", descriptor: "" }, { label: "Cjelovita", descriptor: "" }];
const criteria = [{ id: "struktura", title: "Struktura", levels }, { id: "argument", title: "Argument", levels }];

async function axeClean(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(results.violations.filter((v) => BLOCKING.includes(v.impact ?? ""))).toEqual([]);
}

test("work page: private note apart, confirmation before sending, 'Objavljeno' only from the server's answer, axe clean", async ({ page }) => {
  await submittedWork(page);
  await page.route(`**/api/v1/teacher/assignments/${submitted.assignmentId}/rubric`, (route) => route.fulfill(json({ version: 1, criteria })));
  await page.route(`**/api/v1/teacher/works/${submitted.documentId}/rubric`, (route) => route.fulfill(json({
    rubricVersion: 1, marks: [{ criterionId: "struktura", level: 2, note: NOTE }, { criterionId: "argument", level: 0, note: null }],
  })));
  const sent: Record<string, unknown>[] = [];
  await page.route(`**/api/v1/teacher/works/${submitted.documentId}/assessment-publication`, (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    sent.push(body);
    // As the server: the request key and the expected submission are taken in and never given back.
    const { requestKey: _key, expectedSubmissionId: _expected, unassessedConfirmed: _confirmed, ...published } = body;
    return route.fulfill(json({ id: "c1000000-0000-4000-8000-000000000001", replaces: null, publishedAt: PUBLISHED_AT, ...published }));
  });
  await page.goto(`/aplikacija/nastavnik/rad/${submitted.documentId}`);
  await openWorkFolds(page);

  const card = page.getByRole("region", { name: "Objava studentu" });
  await expect(page.getByLabel("Bilješka za kriterij Struktura")).toHaveValue(NOTE);
  await expect(page.getByText("student je ne vidi")).toBeVisible();
  await expect(card.getByRole("button", { name: "Objavi", exact: true })).toBeDisabled();
  await axeClean(page);

  await card.getByRole("checkbox", { name: "Struktura: Cjelovita" }).check();
  await card.getByLabel("Obrazloženje za studenta").fill("Struktura je jasna.");
  await card.getByRole("checkbox", { name: "Argument: nije primjenjivo" }).check();
  await expect(card.getByRole("button", { name: "Objavi", exact: true })).toBeDisabled();
  await card.getByLabel("Argument: razlog").fill("Rad nema raspravu.");
  await card.getByRole("button", { name: "Objavi", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Što će student vidjeti" });
  await expect(dialog.getByTestId("objava-razine")).toHaveText("Struktura: Cjelovita");
  await expect(dialog.getByTestId("objava-tekst")).toHaveText("Struktura je jasna.");
  await expect(dialog.getByTestId("objava-po-kriteriju")).toHaveText("Argument (nije primjenjivo): Rad nema raspravu.");
  await expect(dialog.getByTestId("objava-neocijenjeni")).toHaveCount(0);
  await expect(dialog).not.toContainText(NOTE);
  expect(sent).toEqual([]);
  await axeClean(page);

  await dialog.getByRole("button", { name: "Objavi studentu" }).click();
  await expect(card.getByTestId("objava-stanje")).toHaveText(/^Objavljeno 13\. ?12\. ?2026/);
  expect(sent).toEqual([{ rubricVersion: 1, selectedLevels: [{ criterionId: "struktura", level: 2 }], feedback: "Struktura je jasna.", criterionExplanations: [{ criterionId: "argument", explanation: "Rad nema raspravu.", notApplicable: true }], unassessedConfirmed: false, expectedSubmissionId: submitted.submissionId, requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
  expect(JSON.stringify(sent)).not.toContain(NOTE);
  await expect(card.getByRole("button", { name: "Objavi ispravak" })).toBeVisible();
  await axeClean(page);
});

test("work page: a server failure shows no 'Objavljeno'", async ({ page }) => {
  await submittedWork(page);
  await page.route(`**/api/v1/teacher/assignments/${submitted.assignmentId}/rubric`, (route) => route.fulfill(json({ version: 1, criteria })));
  await page.route(`**/api/v1/teacher/works/${submitted.documentId}/rubric`, (route) => route.fulfill(json({ rubricVersion: 1, marks: [{ criterionId: "argument", level: 1, note: null }] })));
  await page.route(`**/api/v1/teacher/works/${submitted.documentId}/assessment-publication`, (route) => route.fulfill(json({ code: "unavailable" }, 503)));
  await page.goto(`/aplikacija/nastavnik/rad/${submitted.documentId}`);
  await openWorkFolds(page);
  const card = page.getByRole("region", { name: "Objava studentu" });
  await card.getByRole("checkbox", { name: "Argument: Razvijena" }).check();
  await card.getByRole("button", { name: "Objavi", exact: true }).click();
  await page.getByRole("button", { name: "Objavi studentu" }).click();
  await expect(card.getByRole("alert")).toHaveText("Nije potvrđeno je li objava zapisana na poslužitelju. Osvježite stranicu i provjerite prije nego što pokušate ponovno.");
  await expect(card.getByTestId("objava-stanje")).toHaveCount(0);
});

test("submissions: state per work, 'Objavi pripremljeno' for the selection, state only after the server's answer", async ({ page }) => {
  await fakeServer(page, "teacher");
  await page.route(`**/api/v1/teacher/assignments/${ASSIGNMENT}/submissions`, (route) => route.fulfill(json({ submissions: [
    { studentId: SIME, documentId: "izmisljeni-rad-sime", submitted: true, revision: 1, requestedMinute: "2026-12-15T21:30:00.000Z", afterDeadline: false },
    { studentId: ANA, documentId: DOCUMENT, submitted: true, revision: 1, requestedMinute: "2026-12-15T22:00:00.000Z", afterDeadline: false },
  ] })));
  await page.route(`**/api/v1/teacher/assignments/${ASSIGNMENT}/overview`, (route) => route.fulfill(json({ students: [
    { studentId: SIME, givenName: "Šime", familyName: "Novak", groupName: null, submitted: true, requestedMinute: "2026-12-15T21:30:00.000Z", afterDeadline: false, evidenceRecord: null },
    { studentId: ANA, givenName: "Ana", familyName: "Kovač", groupName: null, submitted: true, requestedMinute: "2026-12-15T22:00:00.000Z", afterDeadline: false, evidenceRecord: null },
  ] })));
  await page.route(`**/api/v1/teacher/assignments/${ASSIGNMENT}/rubric`, (route) => route.fulfill(json({ version: 2, criteria })));
  await page.route(`**/api/v1/teacher/assignments/${ASSIGNMENT}/submission-ids`, (route) => route.fulfill(json({
    items: (route.request().postDataJSON() as { documentIds: string[] }).documentIds.map((documentId) => ({ documentId, revision: 1, submissionId: documentId === DOCUMENT ? ANA_SUBMISSION : SIME_SUBMISSION })),
  })));
  const sent: Record<string, unknown>[] = [];
  await page.route(`**/api/v1/teacher/assignments/${ASSIGNMENT}/assessment-publications`, (route) => {
    const body = route.request().postDataJSON() as { rubricVersion: number; works: { documentId: string; feedback: null }[] };
    sent.push(body);
    return route.fulfill(json({ publications: body.works.map((w) => ({ documentId: w.documentId, created: true, publication: {
      id: "c1000000-0000-4000-8000-000000000002", rubricVersion: body.rubricVersion, selectedLevels: [{ criterionId: "argument", level: 1 }], feedback: null, replaces: null, publishedAt: PUBLISHED_AT } })) }));
  });
  await page.goto(`/aplikacija/nastavnik/zadatak/${ASSIGNMENT}/predaje`);
  const states = page.getByTestId("objava-state");
  await expect(states).toHaveCount(0);
  // The rows fade in; a contrast read during the fade measures the animation, not the text.
  await expect(page.getByRole("checkbox", { name: "Odaberi: Ana Kovač" })).toBeVisible();
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
  // The note is shown with the publishing itself, once a work is picked.
  await expect(page.getByTestId("objava-napomena")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Objavi pripremljeno" })).toHaveCount(0);
  await axeClean(page);

  await page.getByRole("checkbox", { name: "Odaberi: Ana Kovač" }).check();
  await expect(page.getByTestId("objava-napomena")).toHaveText("Uz rad ovdje piše samo objava koju ste poslali s ove stranice.");
  const open = page.getByRole("button", { name: "Objavi pripremljeno" });
  await open.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Objavi pripremljeno studentima" });
  await expect(dialog.getByTestId("objava-names").getByRole("listitem")).toHaveText(["Ana Kovač"]);
  await expect(dialog).toContainText("Privatne bilješke se ne objavljuju.");
  expect(sent).toEqual([]);
  await axeClean(page);
  await dialog.getByRole("button", { name: "Objavi", exact: true }).click();
  await expect(dialog.getByTestId("objava-result").getByRole("listitem")).toHaveText([/^Ana Kovač: objavljeno 13\. ?12\. ?2026/]);
  expect(sent).toEqual([{ rubricVersion: 2, works: [{ documentId: DOCUMENT, feedback: null }], expectedSubmissionIds: [ANA_SUBMISSION], requestKey: expect.stringMatching(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/) }]);
  await axeClean(page);
  await dialog.locator(":scope > header").getByRole("button", { name: "Zatvori", exact: true }).click();
  await expect(states).toHaveText([/^Objava: Objavljeno 13\. ?12\. ?2026/]);
  await expect(page.locator("[data-submission-row]").nth(1).getByTestId("objava-state")).toHaveCount(1);
  await expect(page.getByTestId("objava-napomena")).toHaveCount(1);
});
