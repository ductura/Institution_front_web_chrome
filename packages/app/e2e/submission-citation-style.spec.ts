// D-332: a submitted work keeps the citation style of the moment it was submitted. The student's institution
// changed its setting afterwards; every submission is still shown in its own style, matched by submissionId and never
// by its place in the list. Every person, text and identifier is invented.
import { createHash } from "node:crypto";

import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { expect, test, type Page } from "./fixtures/test";
import { PREDANI_RAD } from "../test-fakes/viz-nastavnik";
import { FIKSNI_DATUM, T1, T3 } from "../test-fakes/viz-scenariji";
import { submissionsMessages } from "../src/host/teacher/submissions/messages.hr";
import { generatedServer } from "./viz/server";

const AT = "2026-11-04T09:00:00.000Z";
const SOURCE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const TEXT = "Kompost nastaje razgradnjom biljnih ostataka ";
const cited = (schemaVersion: 2 | 3) => canonicalizeJcs({
  schemaVersion,
  sources: [{ id: SOURCE, type: "book", authors: [{ kind: "person", family: "Oglednić", given: "Ivo" }], year: 2019,
    title: "Ogledna knjiga o kompostu", place: "Zagreb", publisher: "Ogledna naklada" }],
  nodes: [{ type: "paragraph", id: "bbbbbbbb-bbbb-4bbb-8bbb-000000000001",
    children: [{ type: "text", text: TEXT, marks: [] }, { type: "citation", sourceId: SOURCE }] }],
});
const CITED = cited(2);
/** The live reader refuses a v2 text and leaves it to the older route, so the first screen gets a v3 one. */
const LIVE = cited(3);
const id = (n: number) => `00000000-0000-4000-8000-0000000000a${n}`;
const round = (n: number, revision: number) =>
  ({ kind: "submission", id: id(n), attempt: n, submissionId: id(n), revision, at: AT, afterDeadline: false, receipt: null });

/** The "puno" scenario with the given answers in front of it; `null` lets the scenario answer. */
async function serve(page: Page, role: "student" | "teacher", answer: (path: string, scenario: () => Record<string, unknown>) => unknown, live?: string) {
  const server = generatedServer("puno");
  const reads: string[] = [];
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path.endsWith("/submissions/citation-styles")) reads.push(path);
    const result = server.answer(role, req.method(), path, req.postData());
    const own = req.method() === "GET"
      ? answer(path, () => JSON.parse(String((result as { body?: unknown }).body)) as Record<string, unknown>) : null;
    if (own !== null) return route.fulfill({ json: own });
    if (result === "hang") return undefined;
    if (path === `/api/v1/live/${PREDANI_RAD}` && role === "teacher") {
      // The live reader accepts only canonical bytes whose SHA-256 is the ETag.
      if (live !== undefined) return route.fulfill({ status: 200, contentType: "application/json", body: live, headers: {
        etag: `"${createHash("sha256").update(live).digest("hex")}"`, "ductus-live-state": "submitted" } });
      return route.fulfill({ ...result, headers: { ...result.headers, "ductus-live-state": "submitted" } });
    }
    return route.fulfill(result);
  });
  return reads;
}

/** The student's work returned for revision; the institution cites in APA today. `styles` gets the submission's own id. */
async function openStudent(page: Page, styles: (submissionId: string) => unknown) {
  let submissionId = "";
  const reads = await serve(page, "student", (path, scenario) => {
    if (path === "/api/v1/notifications/returned-for-revision") return { notifications: [{
      id: id(9), targetId: T3, documentId: "izmisljeni-rad-0003", comment: "Ogledni komentar: doradite uvod.",
      revisionDueAt: "2026-12-15T12:00:00.000Z", createdAt: AT, readAt: null }], nextBefore: null };
    if (path.endsWith("/text-check-config")) return { ...scenario(), citationStyle: "apa" };
    if (path === `/api/v1/student/assignments/${T3}/submission`) {
      const state = scenario() as { receipt: { payload: { submissionId: string } } };
      submissionId = state.receipt.payload.submissionId;
      return state;
    }
    if (path.endsWith("/submissions/citation-styles")) return styles(submissionId);
    const version = /^\/api\/v1\/works\/[^/]+\/versions\/(\d+)$/.exec(path);
    return version ? { ...scenario(), revision: Number(version[1]), document: CITED } : null;
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T3}`);
  return { reads, screen: page.locator("[data-predani-rad]") };
}

test("the student's work returned for revision keeps the style it was submitted in", async ({ page }) => {
  const { reads, screen } = await openStudent(page, (submissionId) => ({ submissions: [
    { submissionId: id(8), citationStyle: "apa" }, { submissionId, citationStyle: "ieee" }] }));
  await expect(screen.getByText(TEXT.trim())).toBeVisible();
  // IEEE is neither the institution's present style nor the default one, so an ignored answer cannot pass.
  await expect(screen).toContainText(`${TEXT}[1]`);
  await expect(screen).not.toContainText("(Oglednić, 2019)");
  await expect(screen).not.toContainText(submissionsMessages.styleFailed);
  expect(new Set(reads)).toEqual(new Set([`/api/v1/student/assignments/${T3}/submissions/citation-styles`]));
});

test("the student is told when the style of the submitted work cannot be read", async ({ page }) => {
  // The server answers, but does not name this submission.
  const { screen } = await openStudent(page, () => ({ submissions: [{ submissionId: id(8), citationStyle: "ieee" }] }));
  await expect(screen).toContainText(`${TEXT}(Oglednić, 2019)`);
  await expect(screen.getByText(submissionsMessages.styleFailed)).toBeVisible();
});

test("the teacher opens an earlier round in the style of that round", async ({ page }) => {
  const reads = await serve(page, "teacher", (path) => {
    if (path === `/api/v1/works/${PREDANI_RAD}/versions`) return { versions: [
      { kind: "submission", revision: 7, savedMinute: AT, afterDeadline: false }], nextBeforeRevision: null };
    if (path.startsWith(`/api/v1/teacher/assignments/${T1}/students/`) && path.endsWith("/submission-history")) {
      return { events: [round(1, 2), round(2, 4), round(3, 7)] };
    }
    const version = /\/submission-versions\/(\d+)$/.exec(path);
    if (version) return { revision: Number(version[1]), round: version[1] === "2" ? 1 : 2, current: false, document: CITED };
    // The newest first: the order is not the order of the rounds.
    if (path.endsWith("/submissions/citation-styles")) return { submissions: [
      { submissionId: id(3), citationStyle: "vancouver" }, { submissionId: id(2), citationStyle: "apa" },
      { submissionId: id(1), citationStyle: "ieee" }] };
    return null;
  });
  await page.goto(`/aplikacija/nastavnik/rad/${PREDANI_RAD}`);
  await page.getByRole("button", { name: /^Verzija 7/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Sve predaje" }).click();
  await dialog.getByRole("button", { name: /^Predaja 1/ }).click();
  await expect(dialog.getByText(TEXT.trim())).toBeVisible();
  // IEEE differs from the default style, so an ignored answer cannot pass.
  await expect(dialog).toContainText(`${TEXT}[1]`);
  await expect(dialog).not.toContainText("(Oglednić, 2019)");
  expect(new Set(reads)).toEqual(new Set([`/api/v1/teacher/works/${PREDANI_RAD}/submissions/citation-styles`]));
});

/** The teacher's first screen of a submitted work, without opening a version; `styles` gets the confirmed submission's id. */
async function openTeacher(page: Page, styles: (submissionId: string) => unknown) {
  let submissionId = "";
  const reads = await serve(page, "teacher", (path, scenario) => {
    // The text on screen is that of the receipt: the same revision.
    if (path === `/api/v1/works/${PREDANI_RAD}/versions`) return { versions: [
      { kind: "submission", revision: 7, savedMinute: AT, afterDeadline: false }], nextBeforeRevision: null };
    if (/\/students\/[^/]+\/submission$/.test(path)) {
      const state = scenario() as { receipt?: { payload: { submissionId: string } } };
      submissionId = state.receipt?.payload.submissionId ?? "";
      return state;
    }
    return path.endsWith("/submissions/citation-styles") ? styles(submissionId) : null;
  }, LIVE);
  await page.goto(`/aplikacija/nastavnik/rad/${PREDANI_RAD}`);
  return reads;
}

test("the teacher's first screen of a submitted work uses the style it was submitted in", async ({ page }) => {
  const reads = await openTeacher(page, (submissionId) => ({ submissions: [
    { submissionId: id(8), citationStyle: "apa" }, { submissionId, citationStyle: "ieee" }] }));
  await expect(page.getByText(TEXT.trim()).first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Tekst rada" })).toContainText(`${TEXT}[1]`);
  await expect(page.getByRole("region", { name: "Tekst rada" })).not.toContainText("(Oglednić, 2019)");
  await expect(page.getByRole("region", { name: "Tekst rada" })).not.toContainText(submissionsMessages.styleFailed);
  expect(new Set(reads)).toEqual(new Set([`/api/v1/teacher/works/${PREDANI_RAD}/submissions/citation-styles`]));
});

test("the teacher's first screen says so when the style cannot be read", async ({ page }) => {
  const reads = await openTeacher(page, () => ({ submissions: [{ submissionId: id(8), citationStyle: "ieee" }] }));
  await expect(page.getByRole("region", { name: "Tekst rada" })).toContainText(`${TEXT}(Oglednić, 2019)`);
  await expect(page.getByText(submissionsMessages.styleFailed)).toBeVisible();
  expect(new Set(reads)).toEqual(new Set([`/api/v1/teacher/works/${PREDANI_RAD}/submissions/citation-styles`]));
});
