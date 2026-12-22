// NF-N-OBRAZ-WEB: the teacher's publication to the student. On one work: the private note stays apart, the levels the
// student sees are ticked, the dialog says what the student will see, and "Objavljeno [datum]" shows only after the
// server's answer. On the submissions page: the state of each work and "Objavi pripremljeno" over the selection.
// Fake API, invented people, keyboard only where it counts, axe against WCAG A and AA.
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";

import { BLOCKING, WCAG_TAGS } from "./a11y/check";
import { fakeServer } from "./a11y/fake-server";
import { expect, test, type Page } from "./fixtures/test";
import { openWorkFolds } from "./fixtures/folds";

const ASSIGNMENT = "a5000000-0000-4000-8000-000000000001";
const ANA = "b6000000-0000-4000-8000-000000000001";
const SIME = "b6000000-0000-4000-8000-000000000002";
const DOCUMENT = "izmisljeni-rad-ana";
const PUBLISHED_AT = "2026-12-13T10:00:00.000Z";
const NOTE = "Ogledna privatna bilješka.";
const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const levels = [{ label: "Početna", descriptor: "" }, { label: "Razvijena", descriptor: "" }, { label: "Cjelovita", descriptor: "" }];
const criteria = [{ id: "struktura", title: "Struktura", levels }, { id: "argument", title: "Argument", levels }];

async function axeClean(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(results.violations.filter((v) => BLOCKING.includes(v.impact ?? ""))).toEqual([]);
}

type Vector = { route: string; name: string; response?: { body?: Record<string, unknown> } };
const vectors = JSON.parse(readFileSync(new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as Vector[];
const teacherProfile = vectors.find(({ route, name }) => route === "profile.me.get" && name === "teacher-without-name")?.response?.body;

test("work page: private note apart, confirmation before sending, 'Objavljeno' only from the server's answer, axe clean", async ({ page }) => {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: { ...teacherProfile, roles: ["teacher"] } }));
  await page.route("**/api/v1/profile/interface-locale", (route) => route.fulfill({ json: { locale: null } }));
  await page.route("**/api/v1/teacher/access", (route) => route.fulfill({ json: { access: "allowed", scope: "a".repeat(64) } }));
  await page.route("**/api/v1/teacher/works/*", (route) => route.fulfill({ json: {
    documentId: new URL(route.request().url()).pathname.split("/").at(-1), studentId: ANA, studentName: "Ana Kovač",
    assignmentId: ASSIGNMENT, state: "predano", prevDocumentId: null, nextDocumentId: null,
  } }));
  await page.route(`**/api/v1/teacher/assignments/${ASSIGNMENT}/rubric`, (route) => route.fulfill(json({ version: 1, criteria })));
  await page.route(`**/api/v1/teacher/works/${DOCUMENT}/rubric`, (route) => route.fulfill(json({
    rubricVersion: 1, marks: [{ criterionId: "struktura", level: 2, note: NOTE }, { criterionId: "argument", level: 0, note: null }],
  })));
  const sent: Record<string, unknown>[] = [];
  await page.route(`**/api/v1/teacher/works/${DOCUMENT}/assessment-publication`, (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    sent.push(body);
    // As the server: the request key is taken in and never given back.
    const { requestKey: _key, ...published } = body;
    return route.fulfill(json({ id: "c1000000-0000-4000-8000-000000000001", replaces: null, publishedAt: PUBLISHED_AT, ...published }));
  });
  await page.goto(`/aplikacija/nastavnik/rad/${DOCUMENT}`);
  await openWorkFolds(page);

  const card = page.getByRole("region", { name: "Objava studentu" });
  await expect(page.getByLabel("Bilješka za kriterij Struktura")).toHaveValue(NOTE);
  await expect(page.getByText("student je ne vidi")).toBeVisible();
  await expect(card.getByRole("button", { name: "Objavi", exact: true })).toBeDisabled();
  await axeClean(page);

  await card.getByRole("checkbox", { name: "Struktura: Cjelovita" }).check();
  await card.getByLabel("Obrazloženje za studenta").fill("Struktura je jasna.");
  await card.getByRole("button", { name: "Objavi", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Što će student vidjeti" });
  await expect(dialog.getByTestId("objava-razine")).toHaveText("Struktura: Cjelovita");
  await expect(dialog.getByTestId("objava-tekst")).toHaveText("Struktura je jasna.");
  await expect(dialog).not.toContainText(NOTE);
  expect(sent).toEqual([]);
  await axeClean(page);

  await dialog.getByRole("button", { name: "Objavi studentu" }).click();
  await expect(card.getByTestId("objava-stanje")).toHaveText(/^Objavljeno 13\. ?12\. ?2026/);
  expect(sent).toEqual([{ rubricVersion: 1, selectedLevels: [{ criterionId: "struktura", level: 2 }], feedback: "Struktura je jasna.", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
  expect(JSON.stringify(sent)).not.toContain(NOTE);
  await expect(card.getByRole("button", { name: "Objavi ispravak" })).toBeVisible();
  await axeClean(page);
});

test("work page: a server failure shows no 'Objavljeno'", async ({ page }) => {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: { ...teacherProfile, roles: ["teacher"] } }));
  await page.route("**/api/v1/profile/interface-locale", (route) => route.fulfill({ json: { locale: null } }));
  await page.route("**/api/v1/teacher/access", (route) => route.fulfill({ json: { access: "allowed", scope: "a".repeat(64) } }));
  await page.route("**/api/v1/teacher/works/*", (route) => route.fulfill({ json: {
    documentId: DOCUMENT, studentId: ANA, studentName: "Ana Kovač", assignmentId: ASSIGNMENT, state: "predano", prevDocumentId: null, nextDocumentId: null,
  } }));
  await page.route(`**/api/v1/teacher/assignments/${ASSIGNMENT}/rubric`, (route) => route.fulfill(json({ version: 1, criteria })));
  await page.route(`**/api/v1/teacher/works/${DOCUMENT}/rubric`, (route) => route.fulfill(json({ rubricVersion: 1, marks: [{ criterionId: "argument", level: 1, note: null }] })));
  await page.route(`**/api/v1/teacher/works/${DOCUMENT}/assessment-publication`, (route) => route.fulfill(json({ code: "unavailable" }, 503)));
  await page.goto(`/aplikacija/nastavnik/rad/${DOCUMENT}`);
  await openWorkFolds(page);
  const card = page.getByRole("region", { name: "Objava studentu" });
  await card.getByRole("checkbox", { name: "Argument: Razvijena" }).check();
  await card.getByRole("button", { name: "Objavi", exact: true }).click();
  await page.getByRole("button", { name: "Objavi studentu" }).click();
  await expect(card.getByRole("alert")).toContainText("nije potvrđena");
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
  const sent: Record<string, unknown>[] = [];
  await page.route(`**/api/v1/teacher/assignments/${ASSIGNMENT}/assessment-publications`, (route) => {
    const body = route.request().postDataJSON() as { rubricVersion: number; works: { documentId: string; feedback: null }[] };
    sent.push(body);
    return route.fulfill(json({ publications: body.works.map((w) => ({ documentId: w.documentId, created: true, publication: {
      id: "c1000000-0000-4000-8000-000000000002", rubricVersion: body.rubricVersion, selectedLevels: [{ criterionId: "argument", level: 1 }], feedback: null, replaces: null, publishedAt: PUBLISHED_AT } })) }));
  });
  await page.goto(`/aplikacija/nastavnik/zadatak/${ASSIGNMENT}/predaje`);
  const states = page.getByTestId("objava-state");
  await expect(states).toHaveText(["Objava: Stanje objave nije dostupno na ovoj stranici", "Objava: Stanje objave nije dostupno na ovoj stranici"]);
  await expect(page.getByRole("button", { name: "Objavi pripremljeno" })).toBeDisabled();
  await axeClean(page);

  await page.getByRole("checkbox", { name: "Odaberi: Ana Kovač" }).check();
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
  expect(sent).toEqual([{ rubricVersion: 2, works: [{ documentId: DOCUMENT, feedback: null }], requestKey: expect.stringMatching(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/) }]);
  await axeClean(page);
  await dialog.getByRole("button", { name: "Zatvori" }).click();
  await expect(states.nth(1)).toHaveText(/^Objava: Objavljeno 13\. ?12\. ?2026/);
  await expect(states.nth(0)).toHaveText("Objava: Stanje objave nije dostupno na ovoj stranici");
});
