import { teacherLiveHeaders, teacherSharedHeaders } from "./fixtures/submitted-work";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import type { Locator } from "@playwright/test";

import { axe } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { checkPhonePlan } from "./fixtures/phone-plan";

import type ContractVectors from "../../../src/client/migration-contract-vectors.generated.json";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { REVISION_ZERO_JCS } from "../../editor-core/src/document/document/revision-zero";
import { mentorWorkHr } from "../../../src/components/editor/mentor/work-state/messages.hr";
import { consultationHr as printText } from "../../../src/components/teacher/comments/messages.hr";
import { messagesHr as t } from "../../../src/lib/i18n/messages.hr";
import { n07Messages } from "../src/host/teacher/n07/messages.hr";
import { preSubmitMessages } from "../src/host/teacher/pre-submit/messages.hr";
// The host's own N-08 comments panel (WEB-2154), N-09 replay page (WEB-2159), N-10 summary page (WEB-2157), N-12 consultations (#398) and N-06 frame (WEB-2150) texts.
import { teacherCommentsMessages as comments } from "../src/host/teacher/comments/messages.hr";
import { n09Messages as replay } from "../src/host/teacher/n09/messages.hr";
import { n10Messages as summary } from "../src/host/teacher/n10/messages.hr";
import { workDigestMessages as digest } from "../src/host/teacher/work-digest/messages.hr";
import { n12Messages as consultationMessages } from "../src/host/teacher/n12/messages.hr";
import { workFrameMessages as frame } from "../src/host/teacher/n06/messages.hr";

const assignmentId = "00000000-0000-4000-8000-0000000000a1";
const studentId = "00000000-0000-4000-8000-0000000000e1";
const vectors = JSON.parse(readFileSync(
  new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8",
)) as typeof ContractVectors;
const signed = vectors.find((v) => v.route === "teacher.submission-receipt.get"
  && "state" in v.response.body && v.response.body.state === "potvrdeno")!.response.body;
if (!("receipt" in signed) || !signed.receipt) throw new Error("Missing signed receipt vector");
const documentId = signed.receipt.payload.documentId;
if (typeof documentId !== "string") throw new Error("Missing documentId in signed receipt vector");
// teacher.work.get has no vector for the signed receipt's work: take the server's "middle-work" answer and
// give it that receipt's work, student and assignment (alone in the assignment, so no previous or next work).
const workBody = {
  ...vectors.find((v) => v.route === "teacher.work.get" && v.name === "middle-work")!.response.body,
  documentId, studentId: signed.receipt.payload.principalId, assignmentId: signed.receipt.payload.assignmentId,
  studentName: "Iva Ogledna", prevDocumentId: null, nextDocumentId: null,
};
const profile = vectors.find((v) => v.route === "profile.me.get" && v.name === "teacher-without-name")!.response.body;
const profileBody = { ...profile, roles: ["teacher"] };
const originNothingRecorded = vectors.find((v) => v.route === "work.origin-composition-second.get" && v.name === "nothing-recorded")!.response.body;
const path = `/nastavnik/rad/${encodeURIComponent(documentId)}`;
const work = `/aplikacija${path}`;
const teacherLivePath = `/api/v1/teacher/works/${documentId}/live`;
const receiptPath = `/api/v1/teacher/assignments/${assignmentId}/students/${studentId}/submission`;
const consultationPath = `/api/v1/works/${documentId}/consultation-records`;
const text = "Ogledni odlomak o gradskim vrtovima.";
const manuscript = JSON.parse(REVISION_ZERO_JCS);
manuscript.nodes[0].children = [{ type: "text", marks: [], text }];
const snapshot = canonicalizeJcs(manuscript);
const etag = `"${createHash("sha256").update(snapshot).digest("hex")}"`;

async function fakeServer(page: Page, initial: 200 | 401 | 503 = 200, courses: readonly unknown[] = [], draft = false) {
  let access = initial;
  let studio = { revision: 0, state: "{}", scope: profileBody.journalScope };
  const seen: string[] = [];
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    seen.push(url.pathname);
    switch (url.pathname) {
      case `/api/v1/teacher/works/${documentId}/studio`:
        if (route.request().method() === "PUT") {
          const update = route.request().postDataJSON();
          if (update.revision !== studio.revision || update.scope !== studio.scope) return route.fulfill({ status: 409, json: { error: "conflict" } });
          studio = { ...studio, revision: studio.revision + 1, state: update.state };
        }
        return route.fulfill({ json: studio });
      case "/api/v1/me": return route.fulfill({ json: profileBody });
      case "/api/v1/teacher/access": return route.fulfill({ status: access,
        json: access === 200 ? { access: "allowed", scope: "a".repeat(64) }
          : { error: access === 401 ? "unauthorized" : "unavailable" } });
      case "/api/v1/teacher/courses": return route.fulfill({ json: { courses } });
      // WEB-1804: the host reads the saved interface language once signed in; none is saved here.
      case "/api/v1/profile/interface-locale": return route.fulfill({ json: { locale: null } });
      case "/api/v1/auth/login": return route.fulfill({ contentType: "text/html", body: "<p>Lažni AAI@EduHr</p>" });
      case teacherLivePath: return draft ? route.fulfill({ status: 204 }) : route.fulfill({
        // This fixture opens the historical V1, with a newer signed receipt for V7.
        contentType: "application/json", body: snapshot, headers: teacherLiveHeaders(etag, 1),
      });
      // WEB-2151: the work page also reads the revision requests; none exist for this work.
      case "/api/v1/revision-requests/list": return route.fulfill({ json: { requests: [] } });
      case "/api/v1/process-summary": return route.fulfill({ status: 404, json: { error: "not_found" } });
      // WEB-2157 (#410): the N-10 summary page also reads its details; no summary exists for this work either.
      case "/api/v1/process-summary/details": return route.fulfill({ status: 404, json: { error: "not_found" } });
      case "/api/v1/comments/list": return route.fulfill({ json: { comments: [] } });
      case `/api/v1/works/${documentId}/record-state`: return route.fulfill({
        headers: { "cache-control": "no-store" }, json: { state: draft ? "not_submitted" : "complete", affected: null },
      });
      case "/api/v1/evidence/replay": return route.fulfill({ json: {
        replayFormat: "ductus-evidence-replay-v1", segmentCount: 0, head: null,
        from: 0, next: null, startDocument: null, segments: [], resumeDocuments: {},
      } });
      case `/api/v1/teacher/works/${documentId}`: return route.fulfill({ json: draft ? { ...workBody, state: "nije_predano" } : workBody });
      case receiptPath: return route.fulfill({ json: signed });
      case consultationPath: return route.fulfill({ json: { records: [] } });
      // WEB-2158 (#407): Karta podrijetla reads work.origin-composition-second.get ("nothing-recorded" vector).
      case `/api/v1/works/${documentId}/origin-composition/v2`: return route.fulfill({ json: originNothingRecorded });
      case `/api/v1/works/${documentId}/milestones`: return route.fulfill({ json: { milestones: [] } });
      case `/api/v1/works/${documentId}/versions`: return route.fulfill({ json: {
        versions: [{ kind: "submission", revision: 1, savedMinute: "2026-11-20T12:00:00.000Z", afterDeadline: false }],
        nextBeforeRevision: null,
      } });
      // LOK-WEB-26: everything else goes to the shared fake server, which fails outside the contract.
      default: return route.fallback();
    }
  });
  return { seen, allow: () => { access = 200; } };
}

const draftServer = (page: Page) => fakeServer(page, 200, [], true);

async function sharedDraftServer(page: Page) {
  const fixture = await draftServer(page);
  await page.route(`**${teacherLivePath}`, (route) => route.fulfill({
    contentType: "application/json", body: snapshot, headers: teacherSharedHeaders(etag, 1),
  }));
  return fixture;
}

test("draft replay remains available without entering the submitted reader", async ({ page }) => {
  const { seen } = await draftServer(page);
  await page.goto(work + "?studio=1");
  const header = page.locator("header[data-teacher-live]");
  await expect(header.getByRole("button", { name: "Pisanje", exact: true })).toBeDisabled();
  await expect(header.getByRole("button", { name: "Čitanje", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.locator('[data-teacher-work-links] a[href$="/predaja"], [data-teacher-work-links] a[href$="/pregled"]')).toHaveCount(0);
  await expect(header).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Studio" })).toHaveCount(0);
  await expect(page.locator('aside[aria-label="Alati pregleda"]')).toHaveCount(0);
  await header.getByRole("link", { name: frame.linkReplay, exact: true }).click();
  await expect(page).toHaveURL(work + "/reprodukcija");
  await expect(page.locator("[data-empty-replay] article.sheet")).toBeVisible();
  await expect(page.locator("[data-empty-replay]")).toContainText("Nema zabilježenih promjena.");
  expect(seen).toContain("/api/v1/evidence/replay");
});

// Chromium can deliver the first pointer input after the Studio dialog opens to the parent page instead of
// the sandboxed frame, and the click is then lost. Wait until the frame itself sees the pointer.
async function pointerReady(target: Locator) {
  await expect(async () => {
    await target.page().mouse.move(0, 0);
    await target.hover();
    expect(await target.evaluate((node) => node.matches(":hover"))).toBe(true);
  }).toPass();
}

test("teacher opens the submitted text, replay, signed receipt and consultations under the same base", async ({ page }) => {
  const { seen } = await fakeServer(page);
  await page.goto(work);
  await expect(page.getByText(text)).toBeVisible();
  await expect(page.getByRole("heading", { name: t.comments.title })).toBeVisible();
  // A handed-in work says where the grade is: one press opens the folded card and puts the focus on it.
  await page.getByRole("button", { name: "Ocijeni rad", exact: true }).click();
  const grade = page.getByRole("region", { name: "Radna ocjena", exact: true });
  await expect(grade).toBeFocused();
  await expect(grade.getByRole("group", { name: "Ocjena", exact: true })).toBeInViewport();
  await page.goto(work);
  await page.getByText(mentorWorkHr.mentor, { exact: true }).click();
  await expect(page.getByRole("link", { name: mentorWorkHr.receipt, exact: true })).toHaveAttribute("href", `${work}/predaja`);
  // Daniel 9. 12.: the replay is linked once, in the N-06 frame's navigation.
  await page.getByRole("navigation", { name: frame.linksLabel }).getByRole("link", { name: frame.linkReplay, exact: true }).click();
  await expect(page).toHaveURL(`${work}/reprodukcija?predano=1`);
  // V1 must never replay the history of the signed V7 or fall back to live changes.
  await expect(page.getByText(replay.error.replace(/ Pokušajte ponovno\.$/, ""))).toBeVisible();
  expect(seen).not.toContain("/api/v1/evidence/replay");
  await page.getByRole("link", { name: consultationMessages.backToWork }).click();
  await page.getByRole("link", { name: t.receipt.title }).click();
  await expect(page).toHaveURL(`${work}/predaja`);
  await expect(page.getByText("Iva Ogledna")).toBeVisible();
  await expect(page.getByText(/\bPredano\b/)).toBeVisible();
  // N-07 (WEB-2155): "Prije predaje" links to the N-10 summary page (WEB-2157, #410), its own page under the work.
  await expect(page.getByRole("link", { name: preSubmitMessages.fullSummary, exact: true })).toHaveAttribute("href", `${work}/sazetak`);
  await page.getByRole("link", { name: preSubmitMessages.fullSummary, exact: true }).click();
  await expect(page).toHaveURL(`${work}/sazetak`);
  await expect(page.getByRole("heading", { level: 1, name: summary.title })).toBeVisible();
  await page.getByRole("link", { name: summary.backToWork }).click();
  await expect(page).toHaveURL(work);
  // WEB-2150 (#385): the N-06 frame names the same views in its own navigation.
  // ED-OGL-18-ZAPISNICI: the link keeps the page as its href and opens the records as a window over the work.
  const consultLink = page.getByRole("navigation", { name: frame.linksLabel }).getByRole("link", { name: consultationMessages.title, exact: true });
  await expect(consultLink).toHaveAttribute("href", `${work}/konzultacije`);
  await consultLink.click();
  const consultWindow = page.getByRole("dialog", { name: consultationMessages.title });
  await expect(consultWindow.getByText(consultationMessages.empty)).toBeVisible();
  await consultWindow.getByRole("button", { name: consultationMessages.addMinutes }).click();
  await expect(page.getByRole("dialog", { name: consultationMessages.minutesTitle })).toBeVisible();
  await expect(page).toHaveURL(work);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The page route stays as the fallback (a new tab or a modifier click).
  await page.goto(`${work}/konzultacije`);
  await expect(page.getByText(consultationMessages.empty)).toBeVisible();
  await expect(page.getByRole("link", { name: consultationMessages.backToWork })).toHaveAttribute("href", work);
  await page.getByRole("button", { name: consultationMessages.new }).click();
  await expect(page).toHaveURL(`${work}/konzultacije?novi=1`);
  expect(seen).toContain("/api/v1/comments/list");
  expect(seen).toContain(receiptPath);
});

// F4-NAS-R12 (NAS-30): the assignment's title and kind of work from the teacher's course list, on N-06 and on
// N-07, N-09, N-10 and N-11 under it; one teacher.courses.get read gives N-06 both the title and the deadline.
test("the work and its pages name the student, the kind of work and the assignment's title", async ({ page }, info) => {
  const course = {
    id: "00000000-0000-4000-8000-0000000000c1", name: "Ogledni kolegij", academicYear: "2026/2027", aiPolicy: "partially_allowed",
    assignments: [{
      id: workBody.assignmentId, title: "Ogledni seminar o vrtovima", workType: "seminar_paper",
      opensAt: "2026-10-01T08:00:00.000Z", dueAt: "2026-11-20T22:59:00.000Z", currentVersion: 1, enrolledStudents: 1,
    }],
  };
  const { seen } = await fakeServer(page, 200, [course]);
  const line = "Iva Ogledna, Seminarski rad „Ogledni seminar o vrtovima”";
  await page.goto(work);
  await expect(page.getByRole("heading", { level: 1, name: line })).toBeVisible();
  expect(seen.filter((p) => p === "/api/v1/teacher/courses").length).toBeGreaterThanOrEqual(1);
  await axe(page, info, "nas-r12-n06");
  for (const [sub, label] of [["predaja", "n07"], ["reprodukcija", "n09"], ["sazetak", "n10"], ["usporedba", "n11"]] as const) {
    await page.goto(`${work}/${sub}`);
    await expect(page.getByText(line, { exact: true })).toBeVisible();
    await axe(page, info, `nas-r12-${label}`);
  }
});

test("without the assignment in the course list the work keeps the plain kind and no title", async ({ page }) => {
  await fakeServer(page);
  await page.goto(work);
  await expect(page.getByRole("heading", { level: 1, name: `Iva Ogledna, ${frame.workKind}` })).toBeVisible();
  await page.goto(`${work}/reprodukcija`);
  await expect(page.getByText(`Iva Ogledna, ${frame.workKind}`, { exact: true })).toBeVisible();
  await expect(page.getByText("„")).toHaveCount(0);
});

test("teacher access 401 sends the browser back to the requested view after login", async ({ page }) => {
  const { seen } = await fakeServer(page, 401);
  const requested = `/aplikacija${path}/reprodukcija`;
  await page.goto(requested);
  await expect(page).toHaveURL(/\/api\/v1\/auth\/login\?returnTo=/);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(requested);
  expect(seen).not.toContain("/api/v1/evidence/replay");
});

test("access and receipt errors show a retry and recover after a fresh read", async ({ page }) => {
  const { allow } = await fakeServer(page, 503);
  let failReceipt = true;
  await page.route(`**${receiptPath}`, (route) => failReceipt
    ? route.fulfill({ status: 503, json: { error: "unavailable" } }) : route.fallback());
  await page.goto(`${work}/predaja`);
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Pristup radu trenutačno nije moguće provjeriti.");
  await expect(page.getByText(/\bPredano\b/)).toHaveCount(0);
  allow();
  await page.getByRole("button", { name: t.teacherLiveWork.retry }).click();

  // The N-07 page also holds the (empty) toast region, itself an alert.
  const failed = page.getByRole("main").getByRole("alert").filter({ hasText: n07Messages.error });
  await expect(failed).toBeVisible();
  failReceipt = false;
  // The process summary has a retry of its own; this one belongs to the receipt.
  await failed.locator("xpath=..").getByRole("button", { name: n07Messages.retry }).click();
  await expect(page.getByText(/\bPredano\b/)).toBeVisible();
});

for (const kind of ["formula", "image"] as const) {
  test(`ED-POB-57: a comment on a whole ${kind} is written with its place and leads back to it`, async ({ page }, info) => {
    await fakeServer(page);
    const id = "00000000-0000-4000-8000-0000000000f1";
    const block = kind === "formula" ? { type: "formula", id, tex: "a+b=c" } : { type: "image", id, widthPercent: 60, align: "center", landscape: false, title: "Ogledna shema" };
    const quote = kind === "formula" ? "a+b=c" : "Ogledna shema";
    // Enough text after the block that it starts well above the visible area once scrolled to the end.
    const after = Array.from({ length: 60 }, (_, index) => ({ type: "paragraph",
      id: `00000000-0000-4000-9000-${String(index).padStart(12, "0")}`,
      children: [{ type: "text", marks: [], text: `Ogledni odlomak ${index + 1}` }] }));
    const withBlock = canonicalizeJcs({ ...manuscript, schemaVersion: 4, sources: [], nodes: [...manuscript.nodes, block, ...after] });
    await page.route(`**${teacherLivePath}`, (route) => route.fulfill({
      contentType: "application/json", body: withBlock,
      headers: teacherLiveHeaders(`"${createHash("sha256").update(withBlock).digest("hex")}"`, 1),
    }));
    let sent: unknown = null;
    await page.route("**/api/v1/placed-comments", (route) => {
      sent = route.request().postDataJSON();
      return route.fulfill({ json: { id: "00000000-0000-4000-8000-000000000002" } });
    });
    await page.goto(work);
    await page.locator("[data-new-comment]").click();
    const form = page.getByRole("form", { name: comments.newTitle });
    await form.getByRole("combobox").first().selectOption(`block:${id}`);
    await form.getByRole("textbox").fill("Objasnite oznake.");
    await page.screenshot({ path: info.outputPath(`komentar-${kind}.png`) });
    await form.getByRole("button", { name: comments.newSubmit }).click();
    await expect.poll(() => sent).toMatchObject({ documentId, place: { type: "node", nodeId: id, quote } });

    // The server now returns the comment; its quote must bring the block back into view.
    await page.route("**/api/v1/comments/list", (route) => route.fulfill({ json: { comments: [{
      threadId: "00000000-0000-4000-8000-000000000002", commentId: "00000000-0000-4000-8000-000000000002",
      position: 1, authorRole: "teacher", isOwn: true, body: "Objasnite oznake.", anchor: null, state: "open",
      createdWindow: "2026-11-20T12:00:00.000Z", deletedWindow: null, revision: 1, kind: null, round: 1,
      mandatory: false, confirmed: false, also: [], suggestion: null, place: { type: "node", nodeId: id, quote },
    }] } }));
    await page.reload();
    const target = page.locator(`[data-node-id="${id}"]`);
    await page.getByText(`Ogledni odlomak 60`, { exact: true }).scrollIntoViewIfNeeded();
    await expect(target).not.toBeInViewport();
    await page.locator("article button").filter({ hasText: quote }).click();
    await expect(target).toBeInViewport();
  });
}

test("the anchored comment is shown after the server confirms and returns it", async ({ page }) => {
  await fakeServer(page);
  const comment = "Pojasnite kako ste odabrali primjere vrtova.";
  const id = "00000000-0000-4000-8000-000000000001";
  let finish!: () => void;
  const accepted = new Promise<void>((resolve) => { finish = resolve; });
  let recorded: unknown;
  await page.route("**/api/v1/comments/create", async (route) => {
    expect(route.request().method()).toBe("POST");
    const input = route.request().postDataJSON();
    // INT-15: the live text is named by the newest saved version, here the submission of revision 1.
    expect(input).toMatchObject({ documentId, body: comment, anchor: { quote: text }, revision: 1 });
    await accepted;
    recorded = { threadId: id, commentId: id, position: 1, authorRole: "teacher", isOwn: true,
      body: comment, anchor: input.anchor, state: "open", createdWindow: "2026-11-20T12:00:00.000Z", deletedWindow: null,
      revision: input.revision };
    await route.fulfill({ json: { id } });
  });
  await page.route("**/api/v1/comments/list", (route) => route.fulfill({ json: { comments: recorded ? [recorded] : [] } }));
  try {
    await page.goto(work);
    await expect(page.getByText(comments.empty)).toBeVisible();
    await page.getByText(text).evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });
    const form = page.getByRole("form", { name: comments.newTitle });
    await form.getByRole("textbox", { name: comments.newTitle, exact: true }).fill(comment);
    await form.getByRole("button", { name: comments.newSubmit }).click();
    await expect(form.getByRole("button", { name: comments.newSubmitting })).toBeVisible();
    // While the composer is open, the empty prompt is hidden. No thread exists until the server confirms.
    await expect(form.getByRole("textbox", { name: comments.newTitle, exact: true })).toHaveValue(comment);
    await expect(page.getByText(comments.empty)).toHaveCount(0);
    await expect(page.getByRole("region", { name: comments.title, exact: true }).getByRole("article")).toHaveCount(0);
  } finally {
    finish();
  }
  // The thread the server returned, not the new comment's own text box: that
  // box holds the same text until the answer, so an exact match on the page
  // passed only while it was still there (ZEL-CI-WEB, flaky under load).
  await expect(page.getByRole("form", { name: comments.newTitle })).toHaveCount(0);
  const region = page.getByRole("region", { name: comments.title, exact: true });
  const posted = region.getByRole("article").getByRole("paragraph").filter({ hasText: comment });
  await expect(posted).toBeVisible();
  await expect(posted).toHaveText(new RegExp("^" + comments.own + ", "));
  await expect(page.getByRole("article").getByText(comments.revision.replace("{n}", "1"), { exact: true })).toBeVisible();
});

test("Studio and reading controls preserve the verified work and an unsent comment", async ({ page }) => {
  const { seen } = await fakeServer(page);
  await page.goto(work);
  const paragraph = page.getByRole("textbox", { name: "Tekst rada" }).getByText(text, { exact: true });
  await expect(paragraph).toBeVisible();
  await expect(page.getByText(comments.empty)).toBeVisible();
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Studio").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const fontSize = () => paragraph.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const initial = await fontSize();
  await button("Povećaj tekst").click();
  await expect.poll(fontSize).toBeGreaterThan(initial);
  await button("Vrati na 100 %").click();
  await expect.poll(fontSize).toBe(initial);

  await paragraph.selectText();
  await paragraph.dispatchEvent("mouseup");
  const form = page.getByRole("form", { name: comments.newTitle });
  const input = form.getByRole("textbox", { name: comments.newTitle, exact: true });
  const draft = "Dodajte primjer gradskog vrta.";
  await input.fill(draft);
  await expect(form.locator("blockquote")).toHaveText(text);
  await button("Čitaj bez bočnih ploča").click();
  await expect(form).toBeHidden();
  await expect(paragraph).toBeVisible();
  await button("Izađi iz čitanja").click();
  await expect(input).toHaveValue(draft);
  expect(seen).not.toContain("/api/v1/comments/create");
});

test("the review opens an isolated teacher Studio with the verified paragraph and a path to native tools", async ({ page }) => {
  const { seen } = await fakeServer(page);
  await page.goto(work);
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const frame = page.frameLocator('iframe[title="Ductura Studio"]');
  await expect(frame.getByRole("searchbox")).toBeVisible();
  await expect(frame.locator("[data-sys=role]")).toHaveCount(0);
  await frame.getByRole("searchbox").fill("13");
  await frame.getByRole("searchbox").press("Enter");
  await expect(frame.locator(".d-content")).toContainText(text);
  await frame.getByRole("button", { name: "Više", exact: true }).click();
  await frame.getByRole("button", { name: "Alati aplikacije" }).click();
  await expect(page.getByRole("searchbox", { name: "Pretraži sve alate" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  expect(seen).not.toContain("/api/v1/comments/create");
});

for (const width of [400, 1440]) {
  test(`teacher opens the full practice in a separate tab at ${width}px`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 900 });
    const { seen } = await fakeServer(page);
    await page.goto(work);
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    if (width === 400) await page.getByRole("button", { name: "Sadržaj i alati" }).click();
    const link = page.getByRole("link", { name: "Vježba na oglednom radu", exact: true });
    await expect(link).toHaveAttribute("href", "/aplikacija/studio60/index.html?studio=home");
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeInViewport();
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const opened = context.waitForEvent("page");
    await link.click();
    const sample = await opened;
    await expect(sample.locator(".d-role")).toHaveText("Nastavnik");
    await expect(sample.locator(".d-directory button[data-dgo]")).toHaveCount(49);
    await expect(sample.locator("#paper")).toContainText("Politička participacija mladih");
    await expect(sample.locator("body")).not.toContainText(text);
    expect(await sample.evaluate(() => [window.opener === null, document.referrer])).toEqual([true, ""]);
    await sample.locator(".d-role").click();
    await expect(sample.locator(".d-role")).toHaveText("Student");
    await sample.close();
    await expect(page).toHaveURL(work);
    expect(seen).not.toContain("/api/v1/comments/create");
  });
}

test("the example chooser returns to a private blind review and passes only a confirmed draft to the native form", async ({ page, context }) => {
  const { seen } = await fakeServer(page);
  await page.goto(work);
  await expect(page.getByText(comments.empty)).toBeVisible();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  await studio.getByRole("searchbox").fill("13");
  await studio.getByRole("searchbox").press("Enter");
  const note = "Koje je obilježje zajedničko svim vrtovima?";
  await studio.locator("#as-blind-note").fill(note);
  const more = studio.getByRole("button", { name: "Više", exact: true });
  const example = studio.getByRole("button", { name: "Ogledni rad s obje uloge" });
  for (const escape of [true, false]) {
    // The row sits in the Više window, which closes with the action; it is opened again on every round.
    await more.click();
    await example.click();
    const back = page.getByRole("button", { name: "Natrag u Studio" });
    await expect(back).toBeVisible();
    if (!escape) {
      const practice = page.getByRole("link", { name: /Isprobaj isti alat kao nastavnik/ });
      await expect(practice).toHaveAttribute("href", "/aplikacija/studio60/index.html?studio=blind");
      const opened = context.waitForEvent("page");
      await practice.click();
      const sample = await opened;
      await expect(sample.locator("#as-blind-note")).toHaveValue("");
      await expect(sample.locator("body")).not.toContainText(note);
      await sample.locator("#as-blind-note").fill("Bilješka samo za vježbu");
      await sample.close();
    }
    if (escape) await back.press("Escape");
    else await back.click();
    // The window that held the row closed with the action, so focus returns to the button that opens it.
    await expect(more).toBeFocused();
    await expect(example).toBeHidden();
    await expect(studio.locator("#as-blind-note")).toHaveValue(note);
  }
  await studio.locator("[data-do=as-blind-draft]").click();
  await studio.locator("[data-do=as-blind-publish]").click();
  const form = page.getByRole("form", { name: comments.newTitle });
  await expect(form.getByRole("textbox", { name: comments.newLabel, exact: true })).toHaveValue(note);
  await expect(form).toContainText(text);
  expect(seen).not.toContain("/api/v1/comments/create");
});

test("reviewer preview restores its opener and keeps unsaved instructions separate for each pair", async ({ page }) => {
  await fakeServer(page);
  const writes: string[] = [];
  page.on("request", request => {
    if (request.method() === "PUT" && request.url().endsWith("/studio")) writes.push(request.postDataJSON().state);
  });
  await page.goto(work);
  await expect(page.getByText(comments.empty)).toBeVisible();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  await studio.getByRole("searchbox").fill("26");
  await studio.getByRole("searchbox").press("Enter");
  const task = studio.locator("#as-task");
  const first = "Opiši ograničenja uzorka.";
  const second = "Usporedi dva mjerenja.";
  await task.fill(first);
  const preview = studio.getByRole("button", { name: "Isprobaj kao recenzent" });
  // Some browsers activate a button without focusing it first.
  await preview.dispatchEvent("click");
  await page.getByRole("button", { name: "Natrag u Studio" }).click();
  await expect(preview).toBeFocused();
  await expect(task).toHaveValue(first);
  const pairs = studio.locator("[data-do=as-pair]");
  await pairs.nth(1).click();
  await expect(task).not.toHaveValue(first);
  await task.fill(second);
  await pairs.first().click();
  await expect(task).toHaveValue(first);
  await studio.locator("[data-do=as-task-save]").click();
  await expect.poll(() => writes.at(-1)).toContain(first);
  expect(writes.join("")).not.toContain(second);
  await pairs.nth(1).click();
  await expect(task).toHaveValue(second);
});

test("sentence focus returns to the verified paper and a defence question quotes the selected sentence", async ({ page }) => {
  const { seen } = await fakeServer(page);
  const second = "Uzorak obuhvaća četiri vrta.";
  const data = JSON.parse(snapshot);
  data.nodes[0].children[0].text = text + " " + second;
  const body = canonicalizeJcs(data);
  await page.route(`**${teacherLivePath}`, (route) => route.fulfill({
    contentType: "application/json", body, headers: teacherLiveHeaders(`"${createHash("sha256").update(body).digest("hex")}"`, 1),
  }));
  await page.goto(work);
  await expect(page.getByText(comments.empty)).toBeVisible();
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  const open = async (id: string) => {
    await page.getByRole("button", { name: "Studio", exact: true }).click();
    await studio.getByRole("searchbox").fill(id);
    await studio.getByRole("searchbox").press("Enter");
  };
  await open("53");
  await pointerReady(studio.getByRole("button", { name: "Sljedeća rečenica" }));
  await studio.getByRole("button", { name: "Sljedeća rečenica" }).click();
  await studio.getByRole("button", { name: "Otvori u fokusu" }).click();
  const focus = page.getByRole("group", { name: "Fokus na rečenicu" });
  await expect(focus).toContainText("2 / 2");
  await focus.getByRole("button", { name: "Prethodna rečenica" }).click();
  await expect(focus).toContainText("1 / 2");
  await focus.getByRole("button", { name: "Isključi fokus na rečenicu" }).click();
  await expect(focus).toBeHidden();
  await open("55");
  const question = "Zašto ste odabrali baš ta četiri vrta?";
  const sentence = studio.getByRole("button", { name: "Označi rečenicu 2" });
  await pointerReady(sentence);
  await sentence.click();
  await expect(sentence).toHaveAttribute("aria-pressed", "true");
  await studio.locator("#cm-question").fill(question);
  await studio.locator("[data-sys=teacher]").click();
  await studio.getByRole("button", { name: "Prenesi pitanje u komentar" }).click();
  const form = page.getByRole("form", { name: comments.newTitle });
  await expect(form.getByRole("textbox", { name: comments.newLabel, exact: true })).toHaveValue(question);
  await expect(form).toContainText(second);
  await expect(form).not.toContainText(text);
  expect(seen).not.toContain("/api/v1/comments/create");
});

// The sandboxed Studio runs in its own process: for a few frames after the dialog reopens, Chromium still
// delivers pointer input to the iframe element, so an immediate click is lost. Wait until the target gets it.
async function takesPointer(target: Locator) {
  await expect.poll(async () => { await target.hover(); return target.evaluate(node => node.matches(":hover")); }).toBe(true);
}

test("a teacher previews a defence question and receives a student's cited response in the open Studio", async ({ page }) => {
  await fakeServer(page);
  const repeated = text + " " + text;
  const data = JSON.parse(snapshot);
  data.nodes[0].children[0].text = repeated;
  const body = canonicalizeJcs(data);
  await page.route(`**${teacherLivePath}`, route => route.fulfill({
    contentType: "application/json", body, headers: teacherLiveHeaders(`"${createHash("sha256").update(body).digest("hex")}"`, 1),
  }));
  const threadId = "00000000-0000-4000-8000-000000000001";
  const question = "Na čemu se temelji tvrdnja?";
  const answer = "Drugi odlomak objašnjava zašto.";
  const review = "Koje je ograničenje uzorka?";
  const rows: unknown[] = [];
  const common = { threadId, revision: 1, createdWindow: "2026-11-20T12:00:00.000Z", deletedWindow: null };
  await page.route("**/api/v1/comments/list", route => route.fulfill({ json: { comments: rows } }));
  await page.route("**/api/v1/comments/create", async route => {
    const input = route.request().postDataJSON();
    expect(input.anchor.quote).toBe(text);
    expect(input.body).toBe("Vježba obrane, obrana tvrdnje\n" + question);
    rows.push({ ...common, anchor: input.anchor, state: "open", position: 1, commentId: threadId,
      authorRole: "teacher", isOwn: true, body: input.body });
    await route.fulfill({ json: { id: threadId } });
  });
  const replyId = "00000000-0000-4000-8000-000000000003";
  await page.route("**/api/v1/comments/reply", async route => {
    const input = route.request().postDataJSON();
    expect(input.threadId).toBe(threadId);
    expect(input.body).toContain(review);
    rows.push({ ...common, anchor: null, state: "open", position: 3, commentId: replyId,
      authorRole: "teacher", isOwn: true, body: input.body });
    await route.fulfill({ json: { id: replyId } });
  });
  await page.goto(work);
  await expect(page.getByText(comments.empty)).toBeVisible();
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  async function open() {
    await page.getByRole("button", { name: "Studio", exact: true }).click();
    await studio.getByRole("searchbox").fill("55");
    await studio.getByRole("searchbox").press("Enter");
  }
  await open();
  await studio.getByRole("button", { name: "Označi rečenicu 1" }).click();
  await studio.locator("#cm-question").fill(question);
  await studio.getByRole("button", { name: "Postavi pitanje", exact: true }).click();
  const form = page.getByRole("form", { name: comments.newTitle });
  await expect(form.locator("textarea").first()).toHaveValue(/Vježba obrane/);
  expect(rows).toHaveLength(0);
  await form.getByRole("button", { name: comments.newSubmit }).click();
  await expect(page.locator("[data-thread-number]").filter({ hasText: question })).toBeVisible();
  await open();
  await expect(studio.getByText("Čeka se odgovor")).toBeVisible();
  const waiting = studio.locator(".cm-grid").getByRole("button", { name: "Prikaži kao student" });
  await takesPointer(waiting);
  await waiting.click();
  await expect(studio.getByText("Pregled za studenta", { exact: true })).toBeFocused();
  await expect(studio.getByRole("heading", { name: question, exact: true })).toBeVisible();
  await expect(studio.locator(".cm-marked mark")).toHaveText(text);
  await studio.getByRole("button", { name: "Natrag na obranu" }).click();
  await expect(waiting).toBeFocused();
  expect(rows).toHaveLength(1);
  rows.push({ ...common, anchor: null, state: "answered", position: 2, commentId: "00000000-0000-4000-8000-000000000002",
    authorRole: "student", isOwn: false, body: "Dokaz iz rada, odlomak 1, znak " + (text.length + 2) + "\n„Ogledni odlomak”\n\nObrazloženje\n" + answer });
  await expect(studio.getByText(answer)).toBeVisible({ timeout: 15000 });
  await expect(studio.locator(".cm-root .d-quote").filter({ hasText: /^Ogledni odlomak$/ })).toBeVisible();
  const proof = studio.locator(".cm-root .cm-grid > div .cm-marked").filter({ hasText: repeated }).first();
  await expect(proof.locator("mark")).toHaveText("Ogledni odlomak");
  expect(await proof.locator("mark").evaluate(node => node.previousSibling?.textContent)).toBe(text + " ");
  await studio.locator("#cm-review").fill(review);
  await studio.getByRole("button", { name: "Zatraži suprotni stav" }).click();
  const preview = page.getByRole("dialog", { name: "Poruka studentu" });
  await expect(preview).toContainText(review);
  expect(rows).toHaveLength(2);
  await preview.getByRole("button", { name: "Pošalji studentu" }).click();
  await expect(studio.getByText("Čeka se odgovor")).toBeVisible();
  expect(rows).toHaveLength(3);
});

test("the keyboard reader has a single tab stop and can focus the text", async ({ page }) => {
  await fakeServer(page);
  await page.goto(work);
  const passage = page.getByText(text, { exact: true });
  await expect(passage).toBeVisible();
  const region = page.getByRole("region", { name: "Tekst rada" });
  await region.focus();
  await region.press("Enter");
  await expect(page.getByRole("textbox", { name: "Tekst rada" })).toBeFocused();
});

test("Studio hands the verified passage to a native comment draft and waits for explicit submission", async ({ page }) => {
  await fakeServer(page);
  const sent: unknown[] = [];
  await page.route("**/api/v1/comments/create", async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: { id: "00000000-0000-4000-8000-000000000001" } });
  });
  await page.goto(work);
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await expect(page.getByText(comments.empty)).toBeVisible();
  const openDraft = async () => {
    await page.getByRole("button", { name: "Studio", exact: true }).click();
    const studio = page.frameLocator('iframe[title="Ductura Studio"]');
    await pointerReady(studio.getByRole("button", { name: "Više", exact: true }));
    await studio.getByRole("button", { name: "Više", exact: true }).click();
    await studio.getByRole("button", { name: "Komentar studentu", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Studio" })).toBeHidden();
  };
  const form = page.getByRole("form", { name: comments.newTitle });
  const input = form.getByRole("textbox", { name: comments.newLabel, exact: true });
  await openDraft();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await expect(form).toContainText(text);
  const body = "Koje ste vrtove obuhvatili istraživanjem?";
  await input.fill(body);
  await openDraft();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(body);
  expect(sent).toHaveLength(0);
  await form.getByRole("button", { name: comments.newSubmit }).click();
  await expect(form).toBeHidden();
  expect(sent).toMatchObject([{ documentId, body, anchor: { nodeId: manuscript.nodes[0].id, quote: text }, revision: 1 }]);
});

async function newTeacherWork(page: Page) {
  const { seen } = await draftServer(page);
  let shared = false;
  await page.route("**/api/v1/works/" + documentId + "/versions*", route =>
    route.fulfill({ json: { versions: [], nextBeforeRevision: null } }));
  await page.route(`**${teacherLivePath}`, route => shared
    ? route.fulfill({ contentType: "application/json", body: snapshot, headers: teacherSharedHeaders(etag, 1) })
    : route.fulfill({ status: 204 }));
  await page.goto(work);
  await expect(page.getByText(t.liveView.empty, { exact: true })).toBeVisible();
  return { seen, shareFirstRevision: () => { shared = true; } };
}

for (const width of [400, 1440]) {
  test(`all 60 entries open and return on a blank live work at ${width}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    const { seen } = await newTeacherWork(page);
    const open = page.getByRole("button", { name: "Studio", exact: true });
    const studio = page.frameLocator('iframe[title="Ductura Studio"]');
    const search = studio.getByRole("searchbox", { name: "Pretraži sve alate" });
    await open.click();
    await expect(search).toBeVisible();
    const screens = new Set<string>();
    for (let n = 1; n <= 60; n++) {
      await search.fill(String(n));
      const hit = studio.locator(".su-popis button:not([hidden])");
      await expect(hit).toHaveCount(1);
      const id = await hit.getAttribute("data-dgo");
      expect(id).toBeTruthy();
      screens.add(id!);
      const title = await hit.locator("span").first().innerText();
      await search.press("Enter");
      await expect(studio.locator("#d30-title"), `Tool ${n}`).toHaveText(title);
      await expect(studio.locator(".d-content"), `Tool ${n}`).not.toBeEmpty();
      await expect(studio.locator("[data-sys=comment]")).toBeHidden();
      await studio.locator(".su-alati").click();
      await expect(search).toBeVisible();
    }
    expect(screens.size).toBe(49);
    expect(seen).not.toContain("/api/v1/comments/create");
    expect(errors).toEqual([]);
  });

  test(`new live work at ${width} retains private notes through the first paragraph`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    const { seen, shareFirstRevision } = await newTeacherWork(page);
    const open = page.getByRole("button", { name: "Studio", exact: true });
    const studio = page.frameLocator('iframe[title="Ductura Studio"]');
    const search = studio.getByRole("searchbox", { name: "Pretraži sve alate" });
    await open.click();
    await expect(search).toBeVisible();
    await search.fill("24");
    await search.press("Enter");
    await studio.getByRole("button", { name: "označi hipotezu", exact: true }).click();
    await expect(studio.locator(".d-empty")).toContainText("Nema dostupnih odlomaka");
    await expect(studio.locator("[data-do=rg-review-mark]")).toHaveCount(0);
    await studio.getByRole("button", { name: "Natrag", exact: true }).click();
    await studio.locator(".su-alati").click();
    await search.fill("5");
    await search.press("Enter");
    await studio.getByRole("button", { name: "Dodaj pojam" }).click();
    await studio.locator("#ev-term").fill("Vrt");
    const definition = "Priprema za pregled rada prije prvog odlomka.";
    await studio.locator("#ev-def").fill(definition);
    await studio.getByRole("button", { name: "Spremi pojam" }).click();
    await expect(studio.locator("[data-sync]")).toHaveText("Spremljeno.");
    await studio.locator(".su-alati").click();
    await search.fill("49");
    await search.press("Enter");
    await expect(studio.locator(".d-empty")).toContainText("kad student napiše prvi odlomak");
    await expect(studio.locator("#wrParagraph")).toHaveCount(0);
    shareFirstRevision();
    await expect(studio.locator("#wrParagraph")).toBeVisible({ timeout: 10_000 });
    await expect(studio.locator("[data-do=wr-sentence]").first()).toHaveText(text);
    await page.reload();
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    await open.click();
    await search.fill("5");
    await search.press("Enter");
    await expect(studio.getByText(definition)).toBeVisible();
    expect(seen).not.toContain("/api/v1/comments/create");
    expect(errors).toEqual([]);
  });
}

for (const tool of ["13", "24", "60"]) {
  test(`an incoming first paragraph updates open Studio tool ${tool} without losing private input`, async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 900 });
    const { seen, shareFirstRevision } = await newTeacherWork(page);
    await page.getByRole("button", { name: "Studio", exact: true }).click();
    const studio = page.frameLocator('iframe[title="Ductura Studio"]');
    const search = studio.getByRole("searchbox", { name: "Pretraži sve alate" });
    await search.fill(tool);
    await search.press("Enter");
    const entry = studio.locator("#wt-entry");
    const link = studio.locator("#wt-linked");
    if (tool === "60") {
      await studio.getByRole("button", { name: "Zabilježi etapu", exact: true }).click();
      await entry.fill("Privatni plan");
      await entry.press("ArrowLeft");
      await expect(link.locator("option")).toHaveCount(1);
    } else if (tool === "24") {
      await studio.locator(".d-content [data-do=rg-review-add]").click();
      await expect(studio.locator(".d-empty")).toContainText("Nema dostupnih odlomaka");
    } else {
      await expect(studio.locator(".d-empty")).toContainText("nema odlomaka");
    }
    shareFirstRevision();
    if (tool === "60") {
      await expect(link.locator("option")).toHaveCount(2, { timeout: 10_000 });
      await expect(link).toHaveValue("");
      await expect(entry).toBeFocused();
      await expect(entry).toHaveValue("Privatni plan");
      await expect(entry).toHaveJSProperty("selectionStart", 12);
      await link.selectOption({ index: 1 });
      await expect(link).not.toHaveValue("");
    } else if (tool === "24") {
      await expect(studio.locator(".rg-picked")).toHaveText(text, { timeout: 10_000 });
      await expect(studio.locator("[data-do=rg-review-mark]")).toBeVisible();
    } else {
      await expect(studio.locator(".as-blind-line")).toContainText(text, { timeout: 10_000 });
    }
    expect(seen).not.toContain("/api/v1/comments/create");
  });
}

test("an incoming first paragraph keeps an unfinished private glossary form intact", async ({ page }) => {
  const { seen, shareFirstRevision } = await newTeacherWork(page);
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  const search = studio.getByRole("searchbox", { name: "Pretraži sve alate" });
  await search.fill("5");
  await search.press("Enter");
  await studio.getByRole("button", { name: "Dodaj pojam" }).click();
  const field = studio.locator("#ev-def");
  await studio.locator("#ev-term").fill("Gredica");
  await field.fill("Radna definicija");
  shareFirstRevision();
  await expect(studio.getByText("Stigao je prvi odlomak rada.")).toBeVisible({ timeout: 10_000 });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("Radna definicija");
  await studio.getByRole("button", { name: "Spremi pojam" }).click();
  await expect(studio.locator("[data-sync]")).toHaveText("Spremljeno.");
  await studio.locator(".su-alati").click();
  await search.fill("49");
  await search.press("Enter");
  await expect(studio.locator("[data-do=wr-sentence]").first()).toHaveText(text);
  expect(seen).not.toContain("/api/v1/comments/create");
});

test("private glossary survives reopening the work without becoming a student comment", async ({ page }) => {
  const { seen } = await fakeServer(page);
  await page.goto(work);
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  async function glossary() {
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Studio", exact: true }).click();
    await studio.getByRole("searchbox").fill("5");
    await studio.getByRole("searchbox").press("Enter");
  }
  await glossary();
  await studio.getByRole("button", { name: "Dodaj pojam" }).click();
  await studio.locator("#ev-term").fill("Gradski vrt");
  await studio.locator("#ev-def").fill("Privatna nastavnikova definicija.");
  await studio.getByRole("button", { name: "Spremi pojam" }).click();
  await expect(studio.locator("[data-sync]")).toHaveText("Spremljeno.");
  await page.reload();
  await glossary();
  await expect(studio.getByText("Privatna nastavnikova definicija.")).toBeVisible();
  expect(seen).not.toContain("/api/v1/comments/create");
});

test("the teacher can review both alternatives as a single unsent draft", async ({ page }) => {
  const { seen } = await fakeServer(page);
  await page.goto(work);
  await expect(page.getByText(comments.empty)).toBeVisible();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  await studio.getByRole("searchbox").fill("41");
  await studio.getByRole("searchbox").press("Enter");
  await studio.locator("#mn-topic").fill("Odabir uzorka");
  await studio.locator("#mn-opt-a").fill("Opiši dva vrta.");
  await studio.locator("#mn-opt-b").fill("Usporedi četiri vrta.");
  await expect(studio.getByText(/Student će ih vidjeti tek kad ih preneseš u komentar/)).toBeVisible();
  await studio.getByRole("button", { name: "Prikaži studentu", exact: true }).click();
  await expect(studio.getByText(/Prijedlozi su privatni/)).toBeVisible();
  expect(seen).not.toContain("/api/v1/comments/create");
  await studio.locator("[data-sys=teacher]").click();
  await studio.getByRole("button", { name: "Prenesi oba prijedloga u komentar" }).click();
  const form = page.getByRole("form", { name: comments.newTitle });
  await expect(form.getByRole("textbox", { name: comments.newLabel, exact: true })).toHaveValue(
    "Odabir uzorka\nA) Opiši dva vrta.\nB) Usporedi četiri vrta.\nKoji smjer biraš i zašto?");
  expect(seen).not.toContain("/api/v1/comments/create");
});

test("Studio search fits the sample sheet and the visible keyboard area across rotation", async ({ page }) => {
  await fakeServer(page);
  await page.setViewportSize({ width: 760, height: 900 });
  await page.goto(work);
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Pronađi u radu" });
  const input = dialog.getByRole("searchbox");
  await input.fill("vrtovima");
  await expect(dialog.locator("mark")).toHaveText("vrtovima");
  for (const width of [760, 641, 640, 320, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(dialog).toHaveCSS("width", width + "px");
    await expect.poll(() => dialog.evaluate(el => el.getBoundingClientRect().bottom)).toBe(900);
  }
  await page.evaluate(() => {
    const view = window.visualViewport!;
    Object.defineProperty(view, "height", { configurable: true, value: 260 });
    Object.defineProperty(view, "offsetTop", { configurable: true, value: 40 });
    view.dispatchEvent(new Event("resize"));
  });
  await expect.poll(() => dialog.evaluate(el => {
    const r = el.getBoundingClientRect();
    return r.top >= 40 && r.bottom === 300 && el.scrollWidth <= el.clientWidth;
  })).toBe(true);
  await expect(input).toHaveValue("vrtovima");
  await page.evaluate(() => {
    const view = window.visualViewport!;
    Reflect.deleteProperty(view, "height");
    Reflect.deleteProperty(view, "offsetTop");
    view.dispatchEvent(new Event("scroll"));
  });
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(dialog).toHaveCSS("width", "528px");
  await expect(dialog.getByRole("button", { name: "Zatvori" })).toBeInViewport();
  await input.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("the teacher can search the current text and change the sheet independently of the shell", async ({ page }) => {
  await fakeServer(page);
  await page.goto(work);
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog", { name: "Pronađi u radu" });
  await search.getByRole("searchbox").fill("vrtovima");
  await expect(search.getByRole("status")).toHaveText("Pronađeno u 1 odlomku.");
  await expect(search.locator("mark")).toHaveText("vrtovima");
  await search.getByRole("searchbox").press("Enter");
  await expect(search).toHaveCount(0);
  await page.getByRole("button", { name: "Izgled lista i sučelja" }).click();
  const view = page.getByRole("dialog", { name: "Prikaz rada" });
  await view.getByRole("button", { name: "Tamni", exact: true }).click();
  await view.getByRole("button", { name: "Svijetlo", exact: true }).click();
  await expect(view.getByRole("group", { name: "Sučelje" }).getByRole("button", { pressed: true })).toHaveCSS("background-color", "rgb(231, 231, 229)");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator('[data-paper="dark"]')).toContainText(text);
  await view.getByRole("button", { name: "Povećaj tekst" }).click();
  await expect(view.getByRole("button", { name: "Vrati na 100 %" })).toHaveText("110 %");
  await view.getByRole("button", { name: "Čitaj bez ometanja" }).click();
  await expect(view).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Izađi iz čitanja" })).toBeVisible();
});

test("a teacher can order a revision plan, preview it and prepare a request without sending it", async ({ page }) => {
  const { seen } = await fakeServer(page);
  const items = ["Dodaj izvor.", "Provjeri navod."].map((body, index) => {
    const id = "00000000-0000-4000-8000-00000000000" + (index + 1);
    return { threadId: id, commentId: id, position: 1, authorRole: "teacher", isOwn: true,
      body, anchor: null, state: "open", createdWindow: "2026-11-20T12:00:00.000Z", deletedWindow: null, revision: 1 };
  });
  await page.route("**/api/v1/comments/list", (route) => route.fulfill({ json: { comments: items } }));
  await page.goto(work);
  await expect(page.getByRole("button", { name: "Zatraži doradu", exact: true })).toBeAttached();
  const open = page.getByRole("button", { name: /^Plan.*2/ });
  await open.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Poruka uz plan").fill("Provjeri sljedeće.");
  await expect(dialog).toHaveCount(1);
  await dialog.getByLabel("Uputa 1").fill("Prva uputa.");
  await dialog.getByLabel("Uputa 2").fill("Druga uputa.");
  await dialog.getByRole("button", { name: "Pomakni stavku dolje" }).first().click();
  await expect(dialog.getByLabel("Uputa 1")).toHaveValue("Druga uputa.");
  await dialog.getByRole("button", { name: "Ukloni iz nacrta" }).last().click();
  await dialog.locator("summary").click();
  await dialog.locator("details button").click();
  await dialog.getByLabel("Rok za doradu").fill("2035-09-10");
  await dialog.getByRole("button", { name: "Pregled za studenta" }).click();
  await expect(dialog.getByText("Druga uputa.")).toBeVisible();
  await dialog.getByRole("button", { name: "Pripremi zahtjev" }).click();
  await expect(dialog.getByLabel("Što treba doraditi")).toHaveValue("Provjeri sljedeće.\n\n1. Druga uputa.\n\n2. Prva uputa.");
  await dialog.getByRole("button", { name: "Odustani" }).click();
  await open.click();
  await expect(dialog.getByLabel("Uputa 1")).toHaveValue("Druga uputa.");
  expect(seen.some((url) => url.endsWith("/return-for-revision"))).toBe(false);
});

test("shared plan publishes edited instructions in order and counts only accepted items", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await fakeServer(page);
  const items = ["Dodaj izvor.", "Provjeri navod."].map((body, index) => {
    const id = "00000000-0000-4000-8000-00000000000" + (index + 1);
    return { threadId: id, commentId: id, position: 1, authorRole: "teacher", isOwn: true,
      body, anchor: null, state: "open", createdWindow: "2026-11-20T12:00:00.000Z", deletedWindow: null, revision: 1 };
  });
  await page.route("**/api/v1/comments/list", route => route.fulfill({ json: { comments: items } }));
  await page.route(`**${teacherLivePath}`, route => route.fulfill({
    contentType: "application/json", body: snapshot, headers: teacherLiveHeaders(etag, 1),
  }));
  const createdAt = "2026-12-05T11:20:00.000Z";
  const id = "00000000-0000-4000-8000-00000000e401";
  const published = { id, revision: 1, createdAt, items: items.map((item, index) => ({
    id: item.threadId, position: index + 1, text: index ? "Dodaj izvor." : "Provjeri stranicu.", nodeId: null, steps: [],
  })) };
  let saved = false;
  await page.route("**/api/v1/works/*/revision-plans", route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { plans: saved ? [{ ...published, items:
      published.items.map((item, i) => i ? item : { ...item, steps: [{ seq: 1, kind: "response", state: "revised", text: "Provjereno.", createdAt }] }) }] : [] } });
    expect(route.request().postDataJSON()).toEqual({ revision: 1, items: published.items.map(({ text, nodeId }) => ({ text, nodeId })) });
    saved = true;
    return route.fulfill({ status: 201, json: published });
  });
  await page.route("**/revision-plans/*/items/*/steps", route => {
    expect(route.request().url()).toContain("/" + id + "/items/" + items[0]!.threadId + "/steps");
    expect(route.request().postDataJSON()).toEqual({ kind: "decision", state: "accepted", requestKey: expect.stringMatching(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/) as unknown });
    return route.fulfill({ status: 201, json: { seq: 2, kind: "decision", state: "accepted", text: null, createdAt } });
  });
  await page.goto(work);
  await page.getByRole("button", { name: /^Plan.*2/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Uputa 2").fill("Provjeri stranicu.");
  await dialog.getByRole("button", { name: "Pomakni stavku dolje" }).first().click();
  await dialog.getByRole("button", { name: "Pregled za studenta" }).click();
  await dialog.getByText("Provjeri plan prije objave").click();
  expect(saved).toBe(false);
  await dialog.getByText("Objavi plan studentu").click();
  await expect(dialog.getByText("Ove su stavke već objavljene.")).toBeVisible();
  await dialog.getByRole("button", { name: "Uredi", exact: true }).click();
  await dialog.getByText("Zajednički plan dorade").click();
  const shared = dialog.getByRole("region", { name: "Zajednički plan" });
  await expect(shared).toContainText("0 od 2 riješeno");
  await expect(shared.locator("details").first()).toContainText("Provjeri navod.");
  await shared.locator("summary").first().click();
  await expect(shared.getByText("Vrati na doradu", { exact: true })).toBeDisabled();
  await checkPhonePlan(page, shared, "Dopuni navod na stranici 7.");
  await expect(shared.getByText("Prihvati stavku", { exact: true })).toBeDisabled();
  await expect(shared.getByText("Vrati na doradu", { exact: true })).toBeEnabled();
  await shared.getByRole("textbox").first().fill("");
  await shared.getByText("Prihvati stavku").click();
  await expect(shared).toContainText("1 od 2 riješeno");
  expect(await shared.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test("the signed submission shows its own paragraph total without requesting a comparison", async ({ page }) => {
  const { seen } = await fakeServer(page);
  await page.route(`**${teacherLivePath}`, route => route.fulfill({
    contentType: "application/json", body: snapshot, headers: teacherLiveHeaders(etag, 7, 2),
  }));
  await page.route("**/api/v1/works/*/versions", route => route.fulfill({ json: {
    versions: [{ kind: "submission", revision: 7, savedMinute: "2026-12-20T12:00:00.000Z", afterDeadline: false }],
    nextBeforeRevision: null,
  } }));
  await page.goto(work);
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^Verzija 7/ }).click();
  const dialog = page.getByRole("dialog", { name: "Predane verzije" });
  await expect(dialog.getByRole("button", { name: /^V7\b/ })).toContainText("5 riječi u odlomcima");
  expect(seen.some((url) => url.endsWith("/compare"))).toBe(false);
});

test("version picker reads an earlier submission and compares it without changing the open work", async ({ page }) => {
  await fakeServer(page);
  let requests = 0;
  await page.route("**/api/v1/works/*/compare?*", async (route) => {
    requests++;
    const query = new URL(route.request().url()).searchParams;
    expect(query.get("from")).toBe("1");
    expect(query.get("to")).toBe("7");
    await route.fulfill({ json: { from: 1, to: 7, blocks: [
      { kind: "heading", level: 1, change: "unchanged", text: "Gradski vrtovi" },
      { kind: "paragraph", change: "removed", text: "Raniji opis." },
      { kind: "paragraph", change: "added", text: "Noviji opis rada." },
    ] } });
  });
  await page.goto(work);
  await page.getByRole("button", { name: /^Verzija 1.*Potvrda V7/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: /^V7\b/ })).toContainText("3 riječi u odlomcima");
  await expect(dialog.getByRole("button", { name: /^V1\b/ })).toContainText("2 riječi u odlomcima");
  await dialog.getByRole("button", { name: /^V1\b/ }).click();
  await expect(dialog.getByText("Raniji opis.")).toBeVisible();
  await expect(dialog.getByText("Noviji opis rada.")).toHaveCount(0);
  await dialog.getByRole("button", { name: /Predane verzije/ }).click();
  await dialog.getByRole("button", { name: "Usporedi verzije" }).click();
  await expect(dialog.getByLabel("Starija verzija")).toHaveValue("1");
  await expect(dialog.getByLabel("Novija verzija")).toHaveValue("7");
  await dialog.getByRole("button", { name: "Usporedi", exact: true }).click();
  await expect(dialog.getByRole("article")).toContainText("Noviji");
  await page.setViewportSize({ width: 320, height: 740 });
  await dialog.getByRole("button", { name: "Pregledaj izmjene" }).click();
  await expect(dialog.getByText("Ranija predaja V1")).toBeVisible();
  await expect(dialog.getByText("Novija predaja V7")).toBeVisible();
  await expect(dialog.getByRole("article")).not.toContainText("Gradski vrtovi");
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await dialog.getByRole("button", { name: "Prikaži cijeli rad" }).click();
  await expect(dialog.getByRole("article")).toContainText("Gradski vrtovi");
  expect(requests).toBe(1);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(text)).toBeVisible();
});

test("whole-work comment draft survives closing the dialog without sending it", async ({ page }) => {
  const { seen } = await fakeServer(page);
  await page.goto(work);
  await page.locator("[data-new-comment]").click();
  const dialog = page.getByRole("dialog", { name: "Novi komentar" });
  await dialog.getByLabel("Komentar za studenta").fill("Provjeri naslove u cijelom radu.");
  await dialog.getByRole("button", { name: "Sačuvaj skicu" }).click();
  await expect(dialog).not.toBeVisible();
  await page.locator("[data-new-comment]").click();
  await expect(dialog.getByLabel("Komentar za studenta")).toHaveValue("Provjeri naslove u cijelom radu.");
  expect(seen).not.toContain("/api/v1/comments/create");
});

test("keeping a new comment outside the plan excludes only the confirmed thread", async ({ page }) => {
  await fakeServer(page);
  let published = false;
  const items = ["Opća napomena.", "Provjeri navod."].map((body, index) => {
    const id = "00000000-0000-4000-8000-00000000000" + (index + 1);
    return { threadId: id, commentId: id, position: 1, authorRole: "teacher", isOwn: true,
      body, anchor: null, state: "open", createdWindow: "2026-11-20T12:00:00.000Z", deletedWindow: null, revision: 1 };
  });
  await page.route("**/api/v1/comments/list", route => route.fulfill({ json: { comments: published ? items : [] } }));
  await page.route("**/api/v1/comments/create", route => {
    published = true;
    return route.fulfill({ json: { id: items[0]!.threadId } });
  });
  await page.goto(work);
  await page.locator("[data-new-comment]").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Komentar za studenta").fill(items[0]!.body);
  await expect(dialog.getByLabel("Uvrsti u plan dorade")).not.toBeChecked();
  await dialog.getByRole("button", { name: "Dodaj komentar" }).click();
  await page.getByRole("button", { name: /^Plan.*1/ }).click();
  await expect(dialog.getByLabel("Uputa 1")).toHaveValue(items[1]!.body);
  await dialog.locator("summary").click();
  await dialog.locator("details button").click();
  await expect(dialog.getByLabel("Uputa 1")).toHaveValue(items[0]!.body);
  await expect(dialog.getByLabel("Uputa 2")).toHaveValue(items[1]!.body);
});

test("the teacher can present private slides and prepare a question without changing the manuscript", async ({ page }) => {
  const { seen } = await fakeServer(page);
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  async function slides() {
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Studio", exact: true }).click();
    await studio.getByRole("searchbox").fill("58");
    await studio.getByRole("searchbox").press("Enter");
  }
  await page.goto(work);
  await slides();
  const note = "Privatna napomena za izlaganje.";
  const preview = studio.getByRole("button", { name: "Uredi kao student" });
  await expect(preview).toHaveAccessibleDescription(/ogledni rad.*Nastavnik.*Sastavi slajd/);
  await preview.click();
  const example = page.getByRole("link", { name: /Isprobaj kao student/ });
  await expect(example).toHaveAttribute("href", "/aplikacija/studio60/index.html?studio=slides&preview=student");
  const opened = page.context().waitForEvent("page");
  await example.click();
  const student = await opened;
  await expect(student.locator(".d-role")).toHaveText("Student");
  await student.locator("[data-do=cm-add]").click();
  await expect(student.locator("#cm-copy")).not.toContainText(text);
  await student.close();
  await page.getByRole("button", { name: "Natrag u Studio" }).click();
  await expect(preview).toBeFocused();
  const more = studio.getByRole("button", { name: "Više", exact: true });
  await takesPointer(more);
  await more.click();
  await studio.getByRole("button", { name: "Sastavi slajd" }).click();
  await expect(studio.locator("#cm-search")).toBeFocused();
  await studio.locator("[data-do=cm-whole]").press("Enter");
  await expect(studio.locator("[data-do=cm-whole]")).toBeFocused();
  await studio.locator("#cm-caption").fill("Vrtovi u gradu");
  await studio.locator("#cm-theme").selectOption("night");
  await studio.locator("#cm-notes").fill(note);
  await studio.locator("[data-do=cm-save-slide]").press("Enter");
  await expect(studio.locator("[data-do=cm-present]")).toBeFocused();
  await studio.locator("[data-do=cm-edit]").press("Enter");
  await expect(studio.locator("#cm-search")).toBeFocused();
  await studio.locator("[data-do=cm-cancel]").first().press("Enter");
  await expect(studio.locator("[data-do=cm-edit]")).toBeFocused();
  await expect(studio.locator("[data-sync]")).toHaveText("Spremljeno.");
  await page.reload();
  await slides();
  await expect(studio.locator("article.cm-theme-night")).toContainText("Vrtovi u gradu");
  await studio.getByText("Privatne bilješke", { exact: true }).click();
  await expect(studio.getByText(note, { exact: true })).toBeVisible();
  await studio.getByRole("button", { name: "Pokreni izlaganje" }).click();
  const stage = studio.getByRole("dialog", { name: "Prezentacija" });
  await expect(stage).toContainText(text);
  await expect(stage).not.toContainText(note);
  await stage.getByRole("button", { name: "Uporište" }).click();
  await expect(stage.getByText("Izvorni odlomak", { exact: true })).toBeVisible();
  await stage.getByRole("button", { name: "Završi", exact: true }).click();
  await expect(studio.locator("[data-do=cm-present]")).toBeFocused();
  await expect(studio.locator(".cm-root")).not.toContainText(note);
  await expect(studio.locator("[data-do=cm-edit]")).toHaveCount(0);
  const menu = studio.getByRole("button", { name: "Više", exact: true });
  await menu.click();
  await studio.getByRole("button", { name: "Uređivanje i bilješke" }).click();
  await expect(studio.locator("[data-do=cm-edit]")).toBeFocused();
  await studio.getByText("Privatne bilješke", { exact: true }).click();
  await expect(studio.getByText(note, { exact: true })).toBeVisible();
  await menu.click();
  await studio.getByRole("button", { name: "Pregled bez bilješki" }).click();
  await expect(studio.locator(".cm-root")).not.toContainText(note);
  await expect(studio.locator("[data-do=cm-add]")).toHaveCount(0);
  await studio.getByRole("button", { name: "Pitanje o ovom slajdu" }).click();
  await expect(studio.locator("#cm-copy mark")).toHaveText(text);
  await expect(studio.locator("#cm-question")).toHaveValue("");
  const question = "Na koji se vrt odnosi slajd?";
  await studio.locator("#cm-question").fill(question);
  const openTool = async (id: string) => {
    await studio.locator(".su-alati").click();
    const search = studio.getByRole("searchbox", { name: "Pretraži sve alate" });
    await search.fill(id);
    await search.press("Enter");
  };
  await openTool("55");
  await expect(studio.locator("#cm-question")).toHaveValue("");
  const general = "Što je glavna tvrdnja rada?";
  await studio.locator("#cm-question").fill(general);
  await openTool("58");
  await studio.getByRole("button", { name: "Pitanje o ovom slajdu" }).click();
  await expect(studio.locator("#cm-question")).toHaveValue(question);
  await studio.getByRole("button", { name: "Prikaži kao student" }).click();
  await expect(studio.locator(".cm-root")).toContainText(question);
  await expect(studio.locator(".cm-root")).not.toContainText(note);
  await openTool("55");
  await expect(studio.locator("#cm-question")).toHaveValue(general);
  await studio.getByRole("button", { name: "Zatvori Studio" }).click();
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  expect(seen).not.toContain("/api/v1/comments/create");
});

test("the teacher can read the original and reconnect only the matching local PDF to a saved mark", async ({ page }) => {
  await fakeServer(page);
  const bytes = readFileSync(new URL("../public/studio60/studio/source-assets/ogledni-prilog.pdf", import.meta.url));
  const attachment = { name: "Prilog.pdf", mimeType: "application/pdf", buffer: bytes };
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  const sheet = studio.locator("canvas.src-sheet");
  const highlight = studio.locator(".src-highlight");
  const original = studio.getByRole("button", { name: "Otvori izvornik" });
  const open = async () => {
    await page.goto(work);
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Studio", exact: true }).click();
    await studio.getByRole("searchbox").fill("2");
    await studio.getByRole("searchbox").press("Enter");
  };
  await open();
  const upload = studio.locator("#src-upload");
  await expect(upload).toHaveAccessibleDescription(/do ponovnog učitavanja/);
  await upload.setInputFiles(attachment);
  await expect(studio.locator(".d-toast")).toContainText("PDF je dostupan do ponovnog učitavanja.");
  await studio.locator("[data-sys=teacher]").click();
  await expect(studio.locator("#d-teacher")).toContainText("ponovno poveži izvornik");
  await page.keyboard.press("Escape"); // the Više window is modal: the button behind it cannot be clicked to close it
  await expect(studio.locator("dialog.su-vise")).not.toHaveAttribute("open", "");
  await expect(sheet).toBeVisible({ timeout: 15000 });
  await studio.locator("[data-do=src-next]").click();
  await expect(sheet).toBeVisible();
  await studio.locator("[data-do=src-draw]").click();
  await studio.locator(".src-page").click({ position: { x: 90, y: 120 } });
  const saved = page.waitForResponse(r => r.url().endsWith("/studio") && r.request().method() === "PUT"
    && r.request().postDataJSON().state.includes('"rect":['));
  await studio.locator("[data-do=src-save]").click();
  const state = (await saved).request().postDataJSON().state;
  expect(state).not.toContain(bytes.toString("base64").slice(0, 100));
  await original.click();
  await expect(sheet).toBeVisible();
  await expect(studio.locator("#src-page")).toHaveValue("2");
  const download = page.waitForEvent("download");
  await studio.getByRole("button", { name: "Preuzmi izvornik" }).click();
  expect(readFileSync(await (await download).path())).toEqual(bytes);
  await studio.locator("[data-do=src-prev]").click();
  await expect(studio.locator("#src-page")).toHaveValue("1");
  await page.keyboard.press("Escape");
  await expect(original).toBeFocused();
  await expect(studio.locator("#src-page")).toHaveValue("2");
  await expect(highlight).toBeVisible();
  await open();
  const reconnect = studio.locator("#src-restore");
  await expect(sheet).toBeHidden();
  await reconnect.setInputFiles({ ...attachment, buffer: Buffer.concat([bytes, Buffer.from("\n% druga verzija")]) });
  await expect(studio.getByText(/PDF se razlikuje/)).toBeVisible();
  await expect(sheet).toBeHidden();
  await reconnect.setInputFiles(attachment);
  await expect(studio.locator("#src-file option")).toHaveCount(1);
  await expect(studio.locator("#src-page")).toHaveValue("2");
  await expect(highlight).toBeVisible();

  // An older review only knows the name and page count. It must ask before reusing marks.
  const legacyState = JSON.stringify(JSON.parse(state), (key, value) => key === "digest" ? undefined : value);
  expect(legacyState).not.toEqual(state);
  await page.route("**/teacher/works/*/studio", route => route.request().method() === "GET"
    ? route.fulfill({ json: { scope: profileBody.journalScope, revision: 1, state: legacyState } })
    : route.fallback());
  await open();
  await expect(reconnect).toBeDisabled();
  await studio.getByRole("checkbox", { name: /Potvrđujem da biram isti PDF/ }).check();
  await expect(reconnect).toBeEnabled();
  await reconnect.setInputFiles(attachment);
  await expect(highlight).toBeVisible();
});

test("the teacher menu replays the focused paragraph and returns to the unsaved reminder", async ({ page }) => {
  await sharedDraftServer(page);
  await page.goto(work);
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  await studio.getByRole("searchbox").fill("49");
  await studio.getByRole("searchbox").press("Enter");
  const reminder = studio.locator("#wrNote");
  await reminder.fill("Vrati se na drugi dio.");
  const opener = studio.getByRole("button", { name: "Više", exact: true });
  await opener.click();
  const replayParagraph = studio.getByRole("button", { name: "Reprodukcija odlomka", exact: true });
  await replayParagraph.click();
  const panel = page.getByRole("region", { name: "Reprodukcija", exact: true });
  await expect(panel.getByRole("combobox").locator("option:checked")).toContainText(text);
  await expect(panel.getByRole("link", { name: "Reproduciraj odlomak" })).toHaveAttribute("href", /iz=studio&odlomak=.+/);
  await expect(panel.getByRole("link", { name: "Reproduciraj cijeli rad" })).toBeVisible();
  await panel.getByRole("button", { name: "Natrag u Studio" }).click();
  // The row closed with the Više window, so focus returns to the button that opens it.
  await expect(opener).toBeFocused();
  await expect(replayParagraph).toBeHidden();
  await expect(reminder).toHaveValue("Vrati se na drugi dio.");
});

test("the literature matrix imports only sources from the reviewed submission", async ({ page }) => {
  const { seen } = await fakeServer(page);
  const title = "Ogledni vodič kroz gradske vrtove";
  const record = { id: "00000000-0000-4000-8000-0000000000a2", title, type: "book",
    authors: [{ kind: "organization", name: "Ogledna udruga" }], year: 2024, place: "Zagreb", publisher: "Probni nakladnik" };
  const body = canonicalizeJcs({ ...manuscript, schemaVersion: 3, sources: [record] });
  await page.route(`**${teacherLivePath}`, route => route.fulfill({
    contentType: "application/json", body, headers: teacherLiveHeaders(`"${createHash("sha256").update(body).digest("hex")}"`, 1),
  }));
  await page.goto(work);
  await expect(page.getByRole("button", { name: /^Verzija 1.*Potvrda V7/ })).toBeVisible();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  await studio.getByRole("searchbox").fill("43");
  await studio.getByRole("searchbox").press("Enter");
  await expect(studio.locator(".d-content")).toContainText(title);
  await expect(studio.locator(".d-content")).toContainText("Ogledna udruga");
  await expect(studio.locator(".d-content")).not.toContainText(record.publisher);
  expect(seen.some(path => path.includes("/versions/7"))).toBe(false);
  expect(await studio.locator("body").evaluate(() =>
    (window as unknown as { D30: { host: { read(): { version: string } } } }).D30.host.read().version)).toBe("V1");
});

test("Studio retries an offline first read and hydrates a clean frame on reopening", async ({ page }) => {
  await sharedDraftServer(page);
  let offline = true;
  let writes = 0;
  await page.route("**/api/v1/teacher/works/*/studio", (route) => {
    if (route.request().method() === "PUT") {
      expect(Object.keys(JSON.parse(route.request().postDataJSON().state))).toEqual(["live"]);
      writes++;
    }
    else if (offline) return route.fulfill({ status: 503, json: { error: "unavailable" } });
    return route.fallback();
  });
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  const status = studio.locator("[data-sync]");
  async function open() {
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Studio", exact: true }).click();
    await expect(status).toBeAttached();
  }
  async function glossary() {
    await studio.getByRole("searchbox").fill("5");
    await studio.getByRole("searchbox").press("Enter");
  }
  await page.goto(work);
  await open();
  await expect(status).toContainText("Bilješke nisu učitane");
  await glossary();
  const definition = "Spremljeno nakon ponovne uspostave veze.";
  await studio.getByRole("button", { name: "Dodaj pojam" }).click();
  await studio.locator("#ev-term").fill("Gradski vrt");
  await studio.locator("#ev-def").fill(definition);
  await studio.getByRole("button", { name: "Spremi pojam" }).click();
  await expect(status).toHaveText("Promjene nisu spremljene.");
  expect(writes).toBe(0);
  offline = false;
  await studio.getByRole("button", { name: "Ponovi spremanje" }).click();
  await expect(status).toHaveText("Spremljeno.");
  expect(writes).toBe(1);

  offline = true;
  await page.reload();
  await open();
  await expect(status).toContainText("Bilješke nisu učitane");
  await studio.getByRole("button", { name: "Zatvori Studio" }).click();
  await expect(page.getByRole("dialog", { name: "Studio" })).toBeHidden();
  offline = false;
  await open();
  await expect(status).toHaveText("Privatno spremanje je uključeno.");
  await glossary();
  await expect(studio.getByText(definition, { exact: true })).toBeVisible();
  expect(writes).toBe(1);
});

test("a private note survives phone rotation and reload on a proxy-compressed live work", async ({ page }) => {
  const { seen } = await draftServer(page);
  // Browsers expose the decoded JSON while a compression proxy can retain the weak tag.
  await page.route(`**${teacherLivePath}`, route => route.fulfill({
    contentType: "application/json", body: snapshot, headers: teacherSharedHeaders("W/" + etag, 1),
  }));
  const portrait = { width: 390, height: 844 };
  await page.setViewportSize(portrait);
  await page.goto(work);
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  const openNotes = async () => {
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Studio", exact: true }).click();
    const search = studio.getByRole("searchbox", { name: "Pretraži sve alate" });
    await search.fill("40");
    await search.press("Enter");
  };
  await openNotes();
  const field = studio.locator("#mn-lens-text");
  const save = studio.locator("[data-do=mn-lens-save]");
  await expect(studio.locator("[data-do=mn-lens]").first()).toHaveCSS("min-height", "64px");
  await save.scrollIntoViewIfNeeded();
  expect(await save.evaluate(el => {
    const { x, y, width, bottom } = el.getBoundingClientRect();
    return [y - 0.5, bottom + 0.5].every(py => document.elementFromPoint(x + width / 2, py) === el);
  })).toBe(true);
  await save.click();
  await expect(field).toBeFocused();
  const note = "Privatna priprema za razgovor o vrtovima.";
  await field.fill(note);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(field).toHaveValue(note);
  await expect(studio.locator("#mn-privacy")).toHaveValue("private");
  await expect.poll(() => save.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  await save.click();
  await expect(studio.locator("[data-sync]")).toHaveText("Spremljeno.");
  await page.setViewportSize(portrait);
  await page.reload();
  await openNotes();
  await expect(studio.getByText(note, { exact: true })).toBeVisible();
  expect(seen).not.toContain("/api/v1/comments/create");
});

test("a shared reading perspective previews the anchored comment before sending", async ({ page }) => {
  const { seen } = await fakeServer(page);
  await page.goto(work);
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  await studio.getByRole("searchbox").fill("40");
  await studio.getByRole("searchbox").press("Enter");
  await studio.locator("#mn-lens-text").fill("Kako je odabran uzorak?");
  await studio.locator("#mn-privacy").selectOption("shared");
  await studio.getByRole("button", { name: "Pregledaj komentar" }).click();
  const form = page.getByRole("form", { name: comments.newTitle });
  await expect(form.locator("textarea").first()).toHaveValue("Kako je odabran uzorak?");
  await expect(form).toContainText(text);
  expect(seen).not.toContain("/api/v1/comments/create");
});

test("the plan starts with the teacher's instructions and keeps a student's question optional", async ({ page }) => {
  await fakeServer(page);
  const items = ["Dodaj izvor.", "Koji izvor?", null].map((body, index) => {
    const id = "00000000-0000-4000-8000-00000000000" + (index + 1);
    return { threadId: id, commentId: id, position: 1, authorRole: index === 1 ? "student" : "teacher", isOwn: index !== 1,
      body, anchor: null, state: "open", createdWindow: "2026-11-20T12:00:00.000Z",
      deletedWindow: body ? null : "2026-11-20T13:00:00.000Z", revision: 1 };
  });
  await page.route("**/api/v1/comments/list", route => route.fulfill({ json: { comments: items } }));
  await page.goto(work);
  await page.getByRole("button", { name: /^Plan.*1/ }).click();
  const dialog = page.getByRole("dialog", { name: "Plan dorade" });
  await expect(dialog.getByLabel("Uputa 1")).toHaveValue("Dodaj izvor.");
  await dialog.locator("summary").click();
  await expect(dialog.locator("details button")).toHaveCount(1);
  await dialog.locator("details button").click();
  await expect(dialog.getByLabel("Uputa 2")).toHaveValue("Koji izvor?");
});

test("the teacher can preview an unsent defence as a student without changing role", async ({ page }) => {
  const { seen } = await sharedDraftServer(page);
  await page.goto(work);
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  await studio.getByRole("searchbox").fill("55");
  await studio.getByRole("searchbox").press("Enter");
  await studio.locator("#cm-question").fill("Kako je odabran uzorak?");
  await studio.getByRole("button", { name: "Prikaži kao student" }).click();
  await expect(studio.locator(".cm-root")).toContainText("Kako je odabran uzorak?");
  await expect(studio.locator(".cm-root")).toContainText("Ovo je pregled nacrta.");
  await studio.getByRole("button", { name: "Natrag na obranu" }).click();
  await expect(studio.getByRole("button", { name: "Prikaži kao student" })).toBeFocused();
  await expect(studio.locator("#cm-question")).toHaveValue("Kako je odabran uzorak?");
  expect(seen).not.toContain("/api/v1/comments/create");
});

test("both sample defence tabs stay separate from the teacher's private question", async ({ page, context }) => {
  const { seen } = await sharedDraftServer(page);
  await page.goto(work);
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  await studio.getByRole("searchbox").fill("55");
  await studio.getByRole("searchbox").press("Enter");
  const question = "Kako ste odredili granice uzorka u ovoj predaji?";
  await studio.locator("#cm-question").fill(question);
  const open = studio.getByRole("button", { name: "Otvori karticu za studenta" });
  await expect(open).toHaveAccessibleDescription(/oglednom radu/);
  await open.click();
  const studentLink = page.getByRole("link", { name: /Isprobaj kao student/ });
  await expect(studentLink).toHaveAttribute("href", "/aplikacija/studio60/index.html?studio=live&preview=student");
  const studentTab = context.waitForEvent("page");
  await studentLink.click();
  const student = await studentTab;
  await expect(student.locator(".d-role")).toHaveText("Student");
  const teacherTab = context.waitForEvent("page");
  await student.locator("[data-do=cm-pair]").click();
  const teacher = await teacherTab;
  await expect(teacher.locator(".d-role")).toHaveText("Nastavnik");
  await expect(teacher.locator("#cm-question")).not.toHaveValue(question);
  await expect(teacher.locator("#cm-copy")).not.toContainText(text);
  await teacher.locator("[data-do=cm-start]").click();
  await expect(student.locator("#cm-argument")).toBeVisible();
  await expect(student.locator(".cm-root")).not.toContainText(question);
  await teacher.close();
  await student.close();
  await page.getByRole("button", { name: "Natrag u Studio" }).click();
  await expect(open).toBeFocused();
  await expect(studio.locator("#cm-question")).toHaveValue(question);
  // The role label is gone from the header (the prototype has none). The teacher side is proved by the menu button that only
  // the teacher review renders, by its teacher-only rows in the Više window, and by the teacher's own question (the student's tab never saw it).
  await expect(studio.locator("[data-sys=teacher]")).toHaveText("Više");
  await studio.locator("[data-sys=teacher]").click();
  await expect(studio.locator("#d-teacher [data-sys=rehearse]")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(studio.locator("dialog.su-vise")).not.toHaveAttribute("open", "");
  await expect(studio.locator("[data-sys=teacher]")).toBeFocused();
  await expect(studio.locator(".d-role")).toHaveCount(0);
  expect(seen).not.toContain("/api/v1/comments/create");
});

test("a submitted defence keeps the warning and prepares a comment from the teacher menu", async ({ page }) => {
  const { seen } = await fakeServer(page);
  await page.route(`**${teacherLivePath}`, route => route.fulfill({
    contentType: "application/json", body: snapshot, headers: teacherLiveHeaders(etag, 1),
  }));
  await page.goto(work);
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  await studio.getByRole("searchbox").fill("55");
  await studio.getByRole("searchbox").press("Enter");
  const question = "Na čemu se temelji tvrdnja?";
  await studio.locator("#cm-question").fill(question);
  await expect(studio.getByRole("button", { name: "Postavi pitanje" })).toHaveCount(0);
  await studio.getByRole("button", { name: "Prikaži kao student" }).click();
  await expect(studio.locator(".cm-root")).toContainText("Predani rad je zaključan.");
  await studio.locator(".su-alati").click();
  await studio.getByRole("searchbox").fill("57");
  await studio.getByRole("searchbox").press("Enter");
  await expect(studio.locator("#cm-question")).toHaveValue(question);
  await expect(studio.locator(".cm-root")).toContainText("Za odgovor studenta vrati rad na doradu.");
  const transfer = studio.getByRole("button", { name: "Prenesi pitanje u komentar" });
  const trigger = studio.locator("[data-sys=teacher]");
  await expect(transfer).toBeHidden();
  for (const width of [320, 360, 400]) {
    await page.setViewportSize({ width, height: 800 });
    const notice = studio.locator(".cm-locked");
    await expect(notice).toBeVisible();
    await expect.poll(() => notice.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await trigger.click();
    await expect(transfer).toHaveAccessibleDescription(/Predani rad je zaključan/);
    await expect(transfer).toBeInViewport({ ratio: 0.99 });
    await transfer.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(studio.locator("#cm-question")).toHaveValue(question);
  }
  await trigger.click();
  await transfer.click();
  const form = page.getByRole("form", { name: comments.newTitle });
  await expect(form.locator("textarea").first()).toHaveValue(question);
  expect(seen).not.toContain("/api/v1/comments/create");
});

test.describe("Touch navigation", () => {
  test.use({ hasTouch: true, isMobile: true });
  test("mobile comment tools keep print, keyboard focus and the mentor drawer separate", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const { seen } = await fakeServer(page);
    await page.goto(work);
    const add = page.getByRole("button", { name: "Novi komentar", exact: true });
    const list = page.getByRole("button", { name: "Komentari 0", exact: true });
    await expect(add).toBeVisible();
    await expect(list).toBeVisible();
    const button = (await add.boundingBox())!;
    expect(Math.abs(button.x + button.width / 2 - 160)).toBeLessThan(2);
    expect(button.height).toBeGreaterThanOrEqual(44);
    expect((await list.boundingBox())!.x).toBeGreaterThanOrEqual(button.x + button.width);
    await add.tap();
    const composer = page.getByRole("dialog", { name: "Novi komentar" });
    await expect(composer).toBeVisible();
    await expect.poll(() => composer.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.top > 1 && Math.abs(rect.bottom - innerHeight) <= 1 && Math.abs(rect.width - innerWidth) <= 1;
    })).toBe(true);
    await page.keyboard.press("Escape");
    await expect(composer).toBeHidden();
    await list.tap();
    const panel = page.getByRole("region", { name: comments.title, exact: true });
    await expect(panel.getByText(comments.empty)).toBeVisible();
    await expect(page.locator("[data-review-drawer]")).toBeInViewport();
    const toggle = panel.getByRole("button", { name: comments.tools, exact: true });
    const print = panel.getByRole("button", { name: printText.title, exact: true });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(print).toBeHidden();
    await toggle.tap();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(panel.getByRole("button", { name: t.comments.refresh })).toBeVisible();
    await expect(panel.locator("[data-comment-tools]")).toBeInViewport();
    expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await print.tap();
    const preview = page.getByRole("dialog", { name: printText.title, exact: true });
    await expect(preview.getByText(printText.empty)).toBeVisible();
    await expect(preview.getByRole("heading")).toBeInViewport();
    expect(await preview.evaluate(dialog => {
      const box = dialog.getBoundingClientRect();
      return Math.abs(box.left + box.width / 2 - window.innerWidth / 2);
    })).toBeLessThanOrEqual(1);
    await expect(preview.getByRole("button", { name: printText.print, exact: true })).toBeDisabled();
    expect(await preview.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(preview).toBeHidden();
    await expect(print).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();
    await expect(panel.locator("[data-new-comment]")).toBeVisible();
    expect(seen).not.toContain("/api/v1/comments/create");
  });

  test("mentor on a phone switches views without changing roles and opens replay for the selected paragraph", async ({ page }) => {
    const { seen } = await fakeServer(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(work);
    const manuscript = page.getByRole("textbox", { name: "Tekst rada" });
    await expect(manuscript).toContainText(text);
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    for (const [width, height] of [[390,844],[844,390],[320,568],[568,320],[768,1024],[1440,900]] as const) {
      await page.setViewportSize({ width, height });
      await expect(button("Studio")).toBeInViewport({ ratio: 0.99 });
      await expect(button("Prikaz studenta")).toBeInViewport({ ratio: 0.99 });
      if (width <= 1050) {
        await expect.poll(() => button("Prikaz studenta").evaluate(el => {
          const header = el.closest("header")!;
          const controls = Array.from(header.querySelectorAll("button")).filter(b => !b.closest("nav"));
          return controls.length === 5 && header.scrollWidth <= header.clientWidth + 1 && controls.every(b => {
            const r = b.getBoundingClientRect();
            return r.width >= 44 && r.height >= 44 && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
          });
        })).toBe(true);
      }
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
      await page.screenshot({path: `test-results/editor-roles/mentor-${width}.jpg`, quality: 90, animations: "disabled", caret: "hide"});
      await button("Prikaz studenta").tap();
      await expect(button("Nastavnički prikaz")).toBeInViewport({ ratio: 0.99 });
      await expect(button("Studio")).toHaveCount(0);
      await expect(page.locator("[data-teacher-work-links]")).toBeHidden();
      await expect(manuscript).toContainText(text);
      expect(await manuscript.evaluate(el => el instanceof HTMLElement && el.isContentEditable)).toBe(false);
      if (width === 390) await page.screenshot({path: "test-results/editor-roles/preview-390.jpg", quality: 90, animations: "disabled", caret: "hide"});
      await button("Nastavnički prikaz").tap();
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await button("Studio").tap();
    const iframe = page.frameLocator('iframe[title="Ductura Studio"]');
    await iframe.getByRole("button", { name: "Više", exact: true }).tap();
    await iframe.locator("[data-sys=replay]").tap();
    const picker = page.getByRole("combobox", { name: "Odlomak" });
    await expect(picker).toBeVisible();
    await picker.selectOption({ index: 1 });
    const selected = await picker.inputValue();
    const jump = page.getByRole("link", { name: "Reproduciraj odlomak" });
    await expect(jump).toBeInViewport();
    await page.screenshot({path: "test-results/editor-roles/studio-390.jpg", quality: 90, animations: "disabled", caret: "hide"});
    await jump.tap();
    await expect(page).toHaveURL(work + "/reprodukcija?iz=studio&odlomak=" + encodeURIComponent(selected) + "&predano=1");
    await expect(page.getByText(replay.error.replace(/ Pokušajte ponovno\.$/, ""))).toBeVisible();
    expect(seen).not.toContain("/api/v1/evidence/replay");
    expect(seen).not.toContain("/api/v1/comments/create");
  });
});

for (const width of [400, 1440]) {
  test(`submission rehearsal at ${width} keeps the private draft, discards practice records and sends nothing`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const { seen } = await fakeServer(page);
    const writes: string[] = [];
    page.on("request", request => {
      if (request.method() === "PUT" && request.url().endsWith("/studio")) writes.push(request.url());
    });
    await page.goto(work);
    await expect(page.getByText(comments.empty)).toBeVisible();
    await page.getByRole("button", { name: "Studio", exact: true }).click();
    const studio = page.frameLocator('iframe[title="Ductura Studio"]');
    const copy = page.frameLocator('iframe[title="Vježba na kopiji predaje"]');
    const menu = studio.locator("[data-sys=teacher]");
    const launch = async () => {
      await menu.click();
      await studio.getByRole("button", { name: "Vježba na kopiji predaje" }).click();
      await expect(page.getByText(/Ništa se ne šalje ni trajno sprema/)).toBeVisible();
    };
    const directory = studio.getByRole("searchbox", { name: "Pretraži sve alate" });
    await directory.fill("60");
    await directory.press("Enter");
    await studio.locator("#wt-phase").selectOption({ index: 1 });
    await studio.locator(".wt-band [data-do=add]").click();
    await studio.locator("#wt-entry").fill("Odbačen nacrt");
    await studio.locator(".wt-stage [data-do=cancel]").click();
    await studio.locator(".su-alati").click();
    await directory.fill("13");
    await directory.press("Enter");
    const note = studio.locator("#as-blind-note");
    await note.fill("Samo nastavniku");
    await launch();
    await page.getByRole("button", { name: "Odustani", exact: true }).click();
    await expect(menu).toBeFocused();
    for (let attempt = 0; attempt < 2; attempt++) {
      await launch();
      await page.getByRole("button", { name: "Pokreni vježbu" }).click();
      await expect(copy.locator("#as-blind-note")).toHaveValue("");
      await expect(copy.locator(".d-content")).toContainText(text);
      await expect(copy.locator(".d-content")).not.toContainText("Samo vježba");
      await copy.locator("#as-blind-note").fill("Samo vježba");
      await copy.locator("[data-do=as-blind-draft]").click();
      await expect(copy.locator(".d-content")).toContainText("Samo vježba");
      await copy.locator(".d-x").click();
      await expect(menu).toBeFocused();
      await expect(note).toHaveValue("Samo nastavniku");
    }
    expect(writes).toEqual([]);
    expect(seen).not.toContain("/api/v1/comments/create");
  });
}

async function openRevisionOverview(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await fakeServer(page);
  const old = JSON.parse(snapshot);
  const quote = "Ogledni odlomak o školskim vrtovima.";
  old.nodes[0].children[0].text = quote;
  const threadId = "00000000-0000-4000-8000-000000000001";
  const secondId = "00000000-0000-4000-8000-000000000003";
  const common = { threadId, revision: 1, state: "answered", createdWindow: "2026-11-20T12:00:00.000Z", deletedWindow: null };
  const reply = "Dodala sam vrstu vrta.";
  const anchor = { nodeId: old.nodes[0].id, quote, startHint: 0, endHint: quote.length, prefix: "", suffix: "" };
  await page.route("**/api/v1/comments/list", route => route.fulfill({ json: { comments: [
    { ...common, anchor, position: 1, commentId: threadId, authorRole: "teacher", isOwn: true, body: "Preciziraj vrstu vrta." },
    { ...common, anchor: null, position: 2, commentId: "00000000-0000-4000-8000-000000000002",
      authorRole: "student", isOwn: false, body: reply },
    { ...common, anchor, threadId: secondId, position: 1, commentId: secondId, authorRole: "teacher", isOwn: true, body: "Provjeri naziv vrta." },
  ] } }));
  await page.route(`**${teacherLivePath}`, route => route.fulfill({
    contentType: "application/json", body: snapshot, headers: teacherLiveHeaders(etag, 7, 2),
  }));
  await page.route("**/api/v1/works/*/versions", route => route.fulfill({ json: {
    versions: [{ kind: "submission", revision: 7, savedMinute: "2026-12-20T12:00:00.000Z", afterDeadline: false }],
    nextBeforeRevision: null,
  } }));
  let reads = 0;
  await page.route("**/api/v1/works/*/versions/1", route => {
    reads++;
    return route.fulfill({ json: { revision: 1, document: canonicalizeJcs(old) } });
  });
  const createdAt = "2026-12-05T11:20:00.000Z";
  const items = [threadId, secondId].map((id, i) => ({
    id, threadId: id, position: i + 1, nodeId: anchor.nodeId, text: i ? "Uskladi naziv vrta." : "Navedi koje vrtove istražuješ.",
    steps: [{ seq: 1, kind: "response", state: "revised", text: "Istražujem gradske vrtove.", createdAt }],
  }));
  await page.route("**/api/v1/works/*/revision-plans", route => route.fulfill({ json: {
    linked: true, plans: [{ id: "00000000-0000-4000-8000-00000000e401", revision: 1, createdAt, items }],
  } }));
  await page.goto(work);
  await page.getByRole("button", { name: /^Plan.*2/ }).click();
  const plan = page.getByRole("region", { name: "Zajednički plan" });
  await plan.getByText("Zajednički plan dorade").click();
  return { plan, reads: () => reads, secondId, threadId, createdAt };
}

test("revision overview compares two comments sharing one version", async ({ page }) => {
  const { plan, reads } = await openRevisionOverview(page);
  await plan.getByRole("button", { name: "Prikaži sve izmjene" }).click();
  await expect(plan.locator("ins:visible")).toHaveCount(2);
  expect(reads()).toBe(1);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await plan.evaluate(el => el.scrollIntoView({block:"start"}));
    expect(await plan.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
  await plan.getByRole("button", { name: "Sažmi sve stavke" }).click();
  await expect(plan.locator("details[open]")).toHaveCount(0);
});

test("published plan connects the edited instruction to its teacher comment and actual change", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fakeServer(page);
  const old = JSON.parse(snapshot);
  const quote = "Ogledni odlomak o školskim vrtovima.";
  old.nodes[0].children[0].text = quote;
  const threadId = "00000000-0000-4000-8000-000000000001";
  const common = { threadId, revision: 1, state: "answered", createdWindow: "2026-11-20T12:00:00.000Z", deletedWindow: null };
  const reply = "Dodala sam vrstu vrta.";
  const anchor = { nodeId: old.nodes[0].id, quote, startHint: 0, endHint: quote.length, prefix: "", suffix: "" };
  await page.route("**/api/v1/comments/list", route => route.fulfill({ json: { comments: [
    { ...common, anchor, position: 1, commentId: threadId, authorRole: "teacher", isOwn: true, body: "Preciziraj vrstu vrta." },
    { ...common, anchor: null, position: 2, commentId: "00000000-0000-4000-8000-000000000002",
      authorRole: "student", isOwn: false, body: reply },
  ] } }));
  await page.route(`**${teacherLivePath}`, route => route.fulfill({
    contentType: "application/json", body: snapshot, headers: teacherLiveHeaders(etag, 7, 2),
  }));
  await page.route("**/api/v1/works/*/versions", route => route.fulfill({ json: {
    versions: [{ kind: "submission", revision: 7, savedMinute: "2026-12-20T12:00:00.000Z", afterDeadline: false }],
    nextBeforeRevision: null,
  } }));
  let reads = 0;
  await page.route("**/api/v1/works/*/versions/1", route => {
    reads++;
    return route.fulfill({ json: { revision: 1, document: canonicalizeJcs(old) } });
  });
  const createdAt = "2026-12-05T11:20:00.000Z";
  const item = { id: "00000000-0000-4000-8000-00000000e402", position: 1,
    text: "Navedi koje vrtove istražuješ.", nodeId: anchor.nodeId, threadId, steps: [] };
  const plan = { id: "00000000-0000-4000-8000-00000000e401", revision: 7, createdAt, items: [item] };
  let saved = false;
  let historical = false;
  await page.route("**/api/v1/works/*/revision-plans", route => {
    if (route.request().method() === "GET") expect(route.request().headers().prefer).toBe("include-plan-sources");
    if (route.request().method() === "GET") return route.fulfill({ json: { linked: true, plans: saved ? [{ ...plan, items:
      [{ ...item, ...(historical ? { threadId: undefined } : {}), steps: [{ seq: 1, kind: "response", state: "revised", text: "Istražujem gradske vrtove.", createdAt }] }] }] : [] } });
    expect(route.request().postDataJSON()).toEqual({ revision: 7, items: [{ text: item.text, nodeId: item.nodeId, threadId }] });
    saved = true;
    return route.fulfill({ status: 201, json: plan });
  });
  await page.goto(work);
  await page.getByRole("button", { name: /^Plan.*1/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Uputa 1").fill(item.text);
  await dialog.getByRole("button", { name: "Pregled za studenta" }).click();
  await dialog.getByText("Provjeri plan prije objave").click();
  expect(saved).toBe(false);
  await dialog.getByText("Objavi plan studentu").click();
  await expect(dialog.getByText("Ove su stavke već objavljene.")).toBeVisible();
  await dialog.getByRole("button", { name: "Uredi", exact: true }).click();
  await dialog.getByText("Zajednički plan dorade").click();
  const shared = dialog.getByRole("region", { name: "Zajednički plan" });
  await expect(shared).toContainText("0 od 1 riješeno");
  await shared.locator("summary").first().click();
  await expect(shared).toContainText("Preciziraj vrstu vrta.");
  await expect(shared).toContainText("Istražujem gradske vrtove.");
  await expect(shared).not.toContainText(reply);
  expect(reads).toBe(0);
  await shared.getByRole("button", { name: "Usporedi odlomak" }).click();
  await expect(shared.locator("ins")).toContainText("gradskim");
  await expect(shared.locator("del")).toContainText("školskim");
  for (const [width, height] of [[320, 640], [390, 844], [1440, 1000]] as const) {
    await page.setViewportSize({ width, height });
    await shared.locator("details").first().evaluate(el => el.scrollIntoView({ block: "start" }));
    await expect(shared.locator("ins")).toBeInViewport();
    expect(await shared.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await expect(dialog.getByRole("button", { name: "Zatvori", exact: true })).toBeInViewport();
  }
  await page.setViewportSize({ width: 320, height: 640 });
  await page.reload();
  await page.getByRole("button", { name: /^Plan.*1/ }).click();
  await dialog.getByText("Zajednički plan dorade").click();
  await shared.locator("summary").first().click();
  await expect(shared.getByRole("button", { name: /Izvorni komentar/ })).toBeVisible();
  await shared.getByRole("button", { name: "Usporedi odlomak" }).click();
  await expect(shared.locator("ins")).toContainText("gradskim");
  historical = true;
  await shared.getByRole("button", { name: "Osvježi plan" }).click();
  await expect(shared.getByText(/Izvorni komentar/)).toHaveCount(0);
  await expect(shared.getByRole("button", { name: "Usporedi odlomak" })).toHaveCount(0);
  await shared.getByLabel("Komentari uz isti odlomak").selectOption(threadId);
  await expect(shared.getByRole("button", { name: /Odabrani komentar/ })).toBeVisible();
  await checkPhonePlan(page, shared, "Dodaj izvor.");
  await shared.getByRole("button", { name: /Odabrani komentar/ }).click();
  await expect(dialog).toHaveCount(0);
});

test("mobile revision plan compares the original paragraph and keeps the reply out of student instructions", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await fakeServer(page);
  const old = JSON.parse(snapshot);
  const quote = "Ogledni odlomak o školskim vrtovima.";
  old.nodes[0].children[0].text = quote;
  const threadId = "00000000-0000-4000-8000-000000000001";
  const common = { threadId, revision: 1, state: "answered", createdWindow: "2026-11-20T12:00:00.000Z", deletedWindow: null };
  const reply = "Dodala sam vrstu vrta.";
  const anchor = { nodeId: old.nodes[0].id, quote, startHint: 0, endHint: quote.length, prefix: "", suffix: "" };
  await page.route("**/api/v1/comments/list", route => route.fulfill({ json: { comments: [
    { ...common, anchor, position: 1, commentId: threadId, authorRole: "teacher", isOwn: true, body: "Preciziraj vrstu vrta." },
    { ...common, anchor: null, position: 2, commentId: "00000000-0000-4000-8000-000000000002",
      authorRole: "student", isOwn: false, body: reply },
  ] } }));
  await page.route(`**${teacherLivePath}`, route => route.fulfill({
    contentType: "application/json", body: snapshot, headers: teacherLiveHeaders(etag, 7, 2),
  }));
  await page.route("**/api/v1/works/*/versions", route => route.fulfill({ json: {
    versions: [{ kind: "submission", revision: 7, savedMinute: "2026-12-20T12:00:00.000Z", afterDeadline: false }],
    nextBeforeRevision: null,
  } }));
  let reads = 0;
  await page.route("**/api/v1/works/*/versions/1", route => {
    reads++;
    return route.fulfill({ json: { revision: 1, document: canonicalizeJcs(old) } });
  });
  await page.goto(work);
  await page.getByRole("button", { name: /^Plan.*1/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(reply);
  expect(reads).toBe(0);
  await dialog.getByRole("button", { name: "Usporedi odlomak" }).click();
  await expect(dialog.locator("ins")).toContainText("gradskim");
  await expect(dialog.locator("del")).toContainText("školskim");
  await expect(dialog.locator("ins")).toBeInViewport();
  await expect(dialog.getByText("Čeka pregled")).toBeVisible();
  expect(await dialog.evaluate(el => [el, ...el.querySelectorAll("div")].every(d => d.scrollWidth <= d.clientWidth + 1))).toBe(true);
  await dialog.getByRole("button", { name: "Pregled za studenta" }).click();
  await expect(dialog).not.toContainText(reply);
  await expect(dialog.locator("ins")).toHaveCount(0);
  expect(reads).toBe(1);
  await dialog.getByRole("button", { name: "Zatvori", exact: true }).click();
  await page.getByRole("button", { name: /^Komentari 1$/ }).click();
  const card = page.locator("[data-thread-number]").filter({ hasText: reply });
  await card.getByRole("button", { name: "Usporedi odlomak" }).click();
  await expect(card.locator("ins")).toContainText("gradskim");
  await expect(card.locator("del")).toContainText("školskim");
  expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test("a teacher can try student slides on this submission without opening a sample or saving", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await fakeServer(page);
  await page.goto(work);
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  const writes: string[] = [];
  page.on("request", r => {
    if (r.method() === "PUT" || r.url().endsWith("/comments/create") || r.url().includes("studio60/index.html")) writes.push(r.url());
  });
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  const copy = page.frameLocator('iframe[title="Vježba na kopiji predaje"]');
  await studio.getByRole("searchbox").fill("58");
  await studio.getByRole("searchbox").press("Enter");
  const preview = studio.getByRole("button", { name: "Uredi kao student" });
  await preview.click();
  await page.getByRole("button", { name: "Isprobaj kao student na kopiji ovog rada" }).click();
  await expect(copy.locator(".d-role")).toHaveText("Student");
  await copy.getByRole("button", { name: "Sastavi slajd", exact: true }).click();
  await expect(copy.locator("#cm-copy")).toContainText(text);
  await copy.locator(".d-x").click();
  await expect(preview).toBeFocused();
  // The role label is gone from the header; the teacher side is the one with the teacher menu and its teacher-only rows.
  await expect(studio.locator("[data-sys=teacher]")).toHaveText("Više");
  await expect(studio.locator("#d-teacher [data-sys=rehearse]")).toHaveCount(1);
  await expect(studio.locator(".d-role")).toHaveCount(0);
  expect(writes).toEqual([]);
});

test("a failed Studio frame can retry without reloading the teacher work", async ({ page }) => {
  await fakeServer(page);
  await page.route(/\/studio60\/studio\.html(\?.*)?$/, route => route.abort(), { times: 1 });
  await page.goto(work);
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  await page.getByRole("button", { name: "Pokušaj ponovno", exact: true }).click({ timeout: 16000 });
  await expect(page.frameLocator('iframe[title="Ductura Studio"]').getByRole("searchbox")).toBeVisible();
});

for (const width of [400, 1440]) {
  test(`blind notes stay private across submission and a changed paragraph on return at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const { seen } = await fakeServer(page);
    let stage: "writing" | "submitted" | "returned-private" | "returned" | "P2" = "writing";
    const revised = "Izmijenjeni odlomak o vrtovima u školi.";
    const updates: string[] = [];
    page.on("request", r => {
      if (r.method() === "PUT" && r.url().endsWith("/studio")) updates.push(r.postDataJSON().state);
    });
    await page.route("**/api/v1/teacher/works/" + documentId, route =>
      route.fulfill({ json: { ...workBody, state: stage === "submitted" || stage === "P2" ? "predano" : "nije_predano" } }));
    await page.route("**" + receiptPath, route => stage === "submitted" || stage === "P2" ? route.fallback() : route.fulfill({ json: { state: "none" } }));
    await page.route("**/api/v1/works/" + documentId + "/revision-due", route => route.fulfill({ json: {
      returned: stage.startsWith("returned") ? { round: 1, revisionDueAt: "2026-12-24T22:59:00.000Z", returnedAt: "2026-12-12T12:00:00.000Z" } : null,
    } }));
    await page.route("**/api/v1/works/" + documentId + "/versions", route => stage === "writing" ? route.fulfill({ json: { versions: [], nextBeforeRevision: null } }) :
      stage === "P2" ? route.fulfill({ json: { versions: [{ kind: "submission", revision: 2, savedMinute: "2026-12-20T12:00:00.000Z",
        afterDeadline: false }], nextBeforeRevision: null } }) : route.fallback());
    await page.route(`**${teacherLivePath}`, route => {
      const body = stage === "returned" || stage === "P2" ? snapshot.replace(text, revised) : snapshot;
      const hash = `"${createHash("sha256").update(body).digest("hex")}"`;
      const headers = stage === "submitted" || stage === "returned-private" || stage === "P2"
        ? teacherLiveHeaders(hash, stage === "P2" ? 2 : 1, stage === "P2" ? 2 : 1)
        : teacherSharedHeaders(hash, stage === "returned" ? 2 : 1);
      return route.request().headers()["if-none-match"] === hash ? route.fulfill({ status: 304, headers })
        : route.fulfill({ contentType: "application/json", body, headers });
    });
    const studio = page.frameLocator('iframe[title="Ductura Studio"]');
    const note = "Koje ste vrtove istražili?";
    const open = async () => {
      await page.goto(work);
      await expect(page.getByText(stage === "returned" ? revised : text, { exact: true }).first()).toBeVisible();
      await page.getByRole("button", { name: "Studio", exact: true }).click();
      await studio.getByRole("searchbox").fill("13");
      await studio.getByRole("searchbox").press("Enter");
      await expect(studio.locator("#as-blind-note")).toBeVisible();
    };
    await open();
    await studio.locator(".as-blind-line").first().click();
    await studio.locator("#as-blind-note").fill(note);
    expect(updates).toHaveLength(0);
    const saved = page.waitForResponse(r => r.url().endsWith("/studio") && r.request().method() === "PUT");
    await studio.locator("[data-do=as-blind-draft]").click();
    expect((await saved).ok()).toBe(true);
    expect(JSON.parse(updates[0]!)).toHaveProperty("live");
    expect(updates[0]).not.toContain(text);
    stage = "submitted";
    await open();
    await expect(studio.locator(".d-content")).not.toContainText(note);
    stage = "returned-private";
    await page.goto(work);
    await expect(page.getByText(text, { exact: true }).first()).toBeVisible();
    await expect(page.getByText(revised, { exact: true })).toHaveCount(0);
    stage = "returned";
    await open();
    const entry = studio.locator(".as-entry");
    await expect(entry).toContainText(note);
    const share = entry.locator("[data-do=as-blind-publish]");
    await expect(share).toBeHidden();
    await entry.locator("summary").click();
    await expect(entry.locator(".d-quote")).toContainText(revised);
    await share.click();
    const form = page.getByRole("form", { name: comments.newTitle });
    await expect(form.getByRole("textbox", { name: comments.newLabel, exact: true })).toHaveValue(note);
    await expect(form).toContainText(revised);
    expect(seen).not.toContain("/api/v1/comments/create");
    expect(updates).toHaveLength(1);
    stage = "P2";
    await page.goto(work);
    await expect(page.getByText(t.liveView.submitted, { exact: true }).first()).toBeVisible();
  });
}

test("Studio retains a blind response when a newly shared revision changes the text after the quoted prefix", async ({ page }) => {
  const { seen } = await newTeacherWork(page);
  const prefix = "U istraživanju o školskim vrtovima usporedili smo podatke prikupljene tijekom cijele školske godine u različitim županijama. ";
  let count = 30;
  await page.route(`**${teacherLivePath}`, route => {
    const body = snapshot.replace(text, prefix + "Broj učenika je " + count + ".");
    return route.fulfill({ contentType: "application/json", body, headers: teacherSharedHeaders(`"${createHash("sha256").update(body).digest("hex")}"`, count === 30 ? 1 : 2) });
  });
  await expect(page.getByText(/Broj učenika je 30/).first()).toBeVisible({ timeout: 12000 });
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  await studio.getByRole("searchbox").fill("13");
  await studio.getByRole("searchbox").press("Enter");
  const field = studio.locator("#as-blind-note");
  await field.fill("Zašto baš 30 učenika?");
  count = 48;
  await expect(page.getByText(/Broj učenika je 48/).first()).toBeAttached({ timeout: 12000 });
  await studio.locator("[data-do=as-blind-share]").click();
  await expect(studio.locator(".d-toast")).toContainText("Odlomak se promijenio");
  await expect(field).toHaveValue("Zašto baš 30 učenika?");
  expect(seen).not.toContain("/api/v1/comments/create");
});

test("guided teacher review keeps skipped notes and advances only on a confirmed decision", async ({ page }) => {
  const { plan, secondId, threadId, createdAt } = await openRevisionOverview(page);
  const decisions: string[] = [];
  await page.route("**/revision-plans/*/items/*/steps", route => {
    const body = route.request().postDataJSON();
    decisions.push(route.request().url().split("/").at(-2) + "/" + body.state);
    return route.fulfill({ status: 201, json: { kind: body.kind, state: body.state, seq: 2, text: body.text ?? null, createdAt } });
  });
  await plan.getByRole("button", { name: "Pregledaj odgovore (2)" }).click();
  const queue = plan.getByRole("group", { name: "Pregled odgovora" });
  await expect(plan.locator("ins:visible")).toHaveCount(1);
  for (const width of [390, 320, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 320 ? 640 : 1000 });
    await queue.evaluate(el => el.scrollIntoView({ block: "start" }));
    expect(await plan.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const note = plan.getByRole("textbox", { name: "Razlog za vraćanje na doradu" });
  await note.fill("Dodaj izvor.");
  await queue.getByText("Preskoči").click();
  await expect(note).toHaveValue("");
  expect(decisions).toEqual([]);
  await plan.getByRole("button", { name: "Prihvati stavku" }).click();
  await expect(queue).toContainText("Stavka 2 je prihvaćena.");
  await expect(note).toHaveValue("Dodaj izvor.");
  await plan.getByRole("button", { name: "Vrati na doradu" }).click();
  await expect(queue).toContainText("Nema više odgovora za pregled.");
  expect(decisions).toEqual([secondId + "/accepted", threadId + "/returned"]);
  await queue.getByText("Sve stavke").click();
  await expect(plan.getByText("V1, 1 od 2 riješeno")).toBeVisible();
});

test("guided teacher review keeps the same answer and note after a conflict", async ({ page }) => {
  const { plan } = await openRevisionOverview(page);
  await page.route("**/revision-plans/*/items/*/steps", route => route.fulfill({ status: 409, json: { status: "conflict" } }));
  await plan.getByRole("button", { name: "Pregledaj odgovore (2)" }).click();
  const note = plan.getByRole("textbox", { name: "Razlog za vraćanje na doradu" });
  await note.fill("Dopuni opis.");
  await plan.getByRole("button", { name: "Vrati na doradu" }).click();
  await expect(plan.getByRole("alert")).toBeVisible();
  await expect(note).toHaveValue("Dopuni opis.");
  await expect(plan.getByText("Navedi koje vrtove istražuješ.")).toBeVisible();
  await plan.getByRole("button", { name: "Osvježi stavke" }).click();
  await expect(note).toBeEnabled();
  await expect(note).toHaveValue("Dopuni opis.");
});

for (const width of [390, 1440]) test("accepted items need separate mentor consent at " + width, async ({ page }) => {
  const { plan, createdAt, threadId } = await openRevisionOverview(page);
  await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
  let puts = 0;
  let given = false;
  await page.route("**/works/*/mentor-consent", route => {
    if (route.request().method() === "PUT") {
      expect(route.request().postDataJSON()).toEqual({ given: true, comment: "Izvori su provjereni." });
      given = true;
      puts++;
    }
    const change = { changedAt: createdAt, changedBy: threadId, comment: "Izvori su provjereni." };
    return route.fulfill({ json: { state: given ? "given" : "none", requiredForSubmission: false,
      ...(given ? change : { changedAt: null, changedBy: null, comment: null }), history: given ? [{ ...change, given: true }] : [] } });
  });
  await page.route("**/revision-plans/*/items/*/steps", route => route.fulfill({
    status: 201, json: { kind: "decision", state: "accepted", seq: 2, text: null, createdAt },
  }));
  await plan.getByRole("button", { name: "Pregledaj odgovore (2)" }).click();
  const accept = plan.getByRole("button", { name: "Prihvati stavku" });
  await accept.click();
  const outcome = plan.getByRole("region", { name: "Ishod dorade" });
  await expect(outcome).toHaveCount(0);
  await expect(plan.getByText("Stavka 1 je prihvaćena.")).toBeVisible();
  await accept.click();
  await expect(outcome.getByText("Suglasnost još nije dana")).toBeVisible();
  const start = outcome.getByText("Daj suglasnost za predaju rada");
  await start.click();
  await outcome.getByText("Odustani").click();
  expect(puts).toBe(0);
  await start.click();
  await outcome.getByRole("textbox").fill("Izvori su provjereni.");
  expect(await outcome.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await outcome.getByText("Potvrdi suglasnost").click();
  await expect(outcome.getByText("Suglasnost je dana")).toBeVisible();
  expect(puts).toBe(1);
  await expect(start).toHaveCount(0);
});

// ED-NASTAVNIK-PREDANO: the signed version, comment and private plan must stay together when changing tools.
test("a submitted review keeps V7 locked and restores the private plan on a phone without sending it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fakeServer(page);
  const threadId = "00000000-0000-4000-8000-000000000001";
  const comment = "Objasni odabir vrtova.";
  const instruction = "Navedi tri kriterija za odabir vrtova.";
  const writes: string[] = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET" && /\/(comments\/create|consultation-records|revision-plans|return-for-revision|submission-acceptance)$/.test(path)) {
      writes.push(path);
    }
  });
  await page.route(`**${teacherLivePath}`, route => route.fulfill({
    contentType: "application/json", body: snapshot, headers: teacherLiveHeaders(etag, 7, 2),
  }));
  await page.route("**/api/v1/works/" + documentId + "/versions", route => route.fulfill({ json: {
    versions: [{ kind: "submission", revision: 7, savedMinute: "2026-12-20T12:00:00.000Z", afterDeadline: false }],
    nextBeforeRevision: null,
  } }));
  await page.route("**/api/v1/comments/list", route => route.fulfill({ json: { comments: [
    { threadId, commentId: threadId, position: 1, authorRole: "teacher", isOwn: true, body: comment,
      anchor: null, state: "open", createdWindow: "2026-12-20T12:01:00.000Z", deletedWindow: null, revision: 7 },
  ] } }));
  await page.route("**/api/v1/works/" + documentId + "/revision-plans", route => route.request().method() === "GET"
    ? route.fulfill({ json: { linked: true, plans: [] } }) : route.fallback());

  await page.goto(work);
  const paper = page.getByRole("textbox", { name: "Tekst rada" });
  await expect(paper).toHaveAttribute("aria-readonly", "true");
  await expect(paper).toContainText(text);
  const tools = page.locator("summary").filter({ hasText: "Predani rad V7" });
  await expect(tools).toBeVisible();
  await expect(page.getByRole("region", { name: "Pregled predanog rada" })).toHaveCount(0);
  await tools.press("Enter");
  const review = page.getByRole("region", { name: "Pregled predanog rada" });
  await expect(review).toContainText("Predana verzija V7");
  await expect(review.getByRole("link", { name: "Reprodukcija predane verzije" }))
    .toHaveAttribute("href", work + "/reprodukcija?iz=submitted&promjena=0&predano=7");
  await expect(review.getByRole("link", { name: "Usporedi verzije" })).toHaveAttribute("href", work + "/usporedba");
  await expect(review.getByRole("button", { name: "Komentari (1)" })).toBeVisible();
  await review.getByRole("link", { name: "Zapisnici konzultacija" }).click();
  await expect(page.getByRole("dialog", { name: "Konzultacije" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const open = review.getByRole("button", { name: "Plan dorade" });
  const plan = page.getByRole("dialog", { name: "Plan dorade" });
  await open.click();
  await expect(plan.getByLabel("Uputa 1")).toHaveValue(comment);
  await plan.getByLabel("Uputa 1").fill(instruction);
  await plan.getByLabel("Rok za doradu").fill("2035-09-10");
  await page.keyboard.press("Escape");
  await expect(plan).toHaveCount(0);
  await review.getByRole("button", { name: "Predane verzije" }).click();
  const versions = page.getByRole("dialog", { name: "Predane verzije" });
  await expect(versions.getByRole("button", { name: /^V7\b/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(versions).toHaveCount(0);

  await page.setViewportSize({ width: 400, height: 844 });
  await open.click();
  await expect(plan.getByLabel("Uputa 1")).toHaveValue(instruction);
  await expect(plan.getByLabel("Rok za doradu")).toHaveValue("2035-09-10");
  await plan.getByRole("button", { name: "Pregled za studenta" }).click();
  const preview = page.getByRole("dialog", { name: "Pregled za studenta" });
  await expect(preview.getByText(instruction, { exact: true })).toBeVisible();
  await preview.getByRole("button", { name: "Pripremi zahtjev" }).click();
  const request = page.getByRole("dialog", { name: "Zatražiti doradu?" });
  await expect(request.getByLabel("Što treba doraditi")).toHaveValue("1. " + instruction);
  await request.getByRole("button", { name: "Odustani" }).click();
  await expect(request).toHaveCount(0);
  await review.getByRole("button", { name: "Predaja i dorada" }).click();
  await expect(page.locator('[data-tool="facts"]')).toBeFocused();
  await expect(page.getByRole("button", { name: "Zatraži doradu", exact: true })).toBeInViewport();
  await expect(page).toHaveURL(work);
  await expect(paper).toContainText(text);
  expect(await paper.evaluate(el => el instanceof HTMLElement && el.isContentEditable)).toBe(false);
  expect(writes).toEqual([]);
});

// NTE-RS-1: "Sažetak rada na jednoj stranici" heads the N-10 page once the summary is read: five rows, each with its
// value and explanation, over the contract's own vectors (process summary, its details, the assignment's range).
test("the summary page opens with the one-page work digest, every indicator explained", async ({ page }, info) => {
  const pick = (route: string, name: string) => vectors.find((v) => v.route === route && v.name === name)!.response.body;
  const assignment = { ...pick("institution.assignment.get", "current"), assignmentId: workBody.assignmentId, wordMin: 2, wordMax: 10 };
  const { seen } = await fakeServer(page);
  await page.route("**/api/v1/process-summary", (route) => route.fulfill({ json: pick("projection.process-summary.post", "summary") }));
  await page.route("**/api/v1/process-summary/details", (route) => route.fulfill({ json: pick("projection.process-summary-details.post", "summary") }));
  await page.route(`**/api/v1/institution/assignments/${workBody.assignmentId}`, (route) => route.fulfill({ json: assignment }));
  await page.goto(`${work}/sazetak`);
  await expect(page.getByRole("heading", { level: 2, name: digest.heading })).toBeVisible();
  const figures = page.getByRole("list", { name: digest.listLabel }).getByRole("listitem");
  await expect(figures).toHaveText([
    "5riječi, traži se 2 do 10",
    "1 h 15 minpisanja, 1 sesija",
    "0 od 0izvora s popisa navedeno",
    "Bez odstupanjaoblik rada, Lekta",
    "Cjelovitzapis pisanja",
  ]);
  await page.getByText(digest.meaning, { exact: true }).press("Enter");
  await expect(page.locator("[data-meaning]")).toHaveText([
    "Broje se riječi u tijelu rada. Broj ne pokazuje kvalitetu teksta.",
    "Minute uređivanja izvan zabilježenih praznina broje se jednom, bez stanki duljih od pet minuta. Taj zbroj ne mjeri trud ni vrijeme razmišljanja.",
    "Broje se različiti izvori s popisa navedeni u editoru. Broj ne pokazuje jesu li prikladni.",
    "Broje se odstupanja u obliku rada. Lekta ovdje ne ocjenjuje sadržaj.",
    "Praznine označavaju dijelove zapisa koji nedostaju. Ni cjelovit zapis ne pokazuje tko je pisao.",
  ]);
  const rows = page.getByRole("list", { name: digest.meaning }).getByRole("listitem");
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(0)).toContainText("5 riječi");
  await expect(rows.nth(0)).toContainText("Zadatak traži 2 do 10 riječi.");
  await expect(rows.nth(0)).toContainText(digest.words.explain);
  await expect(rows.nth(1)).toContainText("1 h 15 min");
  await expect(rows.nth(2)).toContainText("0 citiranih izvora");
  await expect(rows.nth(3)).toContainText(digest.lekta.explain);
  await expect(rows.nth(4)).toContainText(digest.record.complete);
  await expect(rows.nth(4)).toContainText(digest.record.explain);
  expect(seen).toContain(teacherLivePath);
  await page.getByText("Svi podaci", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Karta podrijetla" })).toBeVisible();
  await axe(page, info, "nte-rs-1-sazetak-rada");
});

// OC-89: the whole rubric of a submitted work is marked with the keyboard alone, and the grading page passes axe.
const TITLES = ["Tema rada", "Argument", "Izvori"];
const criterion = (title: string, i: number) => ({ id: `k${i}`, title,
  levels: [1, 2, 3].map((n) => ({ label: `${title} ${n}`, descriptor: `Ogledni opis ${n}.` })) });

/** Presses Tab until the target holds the focus; fails when a whole round of the page never reaches it. */
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 150 && !(await target.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(target).toBeFocused();
}

async function openRubric(page: Page, puts: { id: string; level: number | null; note: string | null }[]) {
  await fakeServer(page);
  // The text on screen is the version the signed receipt names, so the marks can be entered for that submission.
  await page.route(`**${teacherLivePath}`, (route) => route.fulfill({
    contentType: "application/json", body: snapshot, headers: teacherLiveHeaders(etag, signed.receipt!.payload.revision, 2),
  }));
  await page.route(`**/api/v1/works/${documentId}/versions**`, (route) => route.fulfill({ json: {
    versions: [{ kind: "submission", revision: signed.receipt!.payload.revision, savedMinute: "2026-11-20T12:00:00.000Z", afterDeadline: false }],
    nextBeforeRevision: null } }));
  await page.route(`**/api/v1/teacher/assignments/${assignmentId}/rubric`, (route) =>
    route.fulfill({ json: { version: 3, criteria: TITLES.map(criterion) } }));
  await page.route(`**/api/v1/teacher/works/${documentId}/rubric`, (route) => route.fulfill({ json: {
    rubricVersion: 3, marks: TITLES.map((_, i) => ({ criterionId: `k${i}`, level: null, note: null })) } }));
  await page.route(`**/api/v1/teacher/works/${documentId}/rubric/**`, (route) => {
    const id = new URL(route.request().url()).pathname.split("/").filter((p) => /^k\d$/.test(p))[0]!;
    const body = route.request().postDataJSON() as { level: number | null; note: string | null };
    puts.push({ id, level: body.level, note: body.note });
    return route.fulfill({ json: { criterionId: id, level: body.level, note: body.note } });
  });
  await page.goto(work);
  // The review tools are a closed group, on a submitted work behind a tab of the rail: both are opened by keyboard.
  const summary = page.locator("details > summary").filter({ hasText: frame.foldTools });
  await summary.waitFor({ state: "attached" });
  const panel = page.locator("[role=tabpanel]").filter({ has: summary });
  if (await panel.count() && await panel.first().isHidden()) {
    const tab = page.locator(`[id="${await panel.first().getAttribute("aria-labelledby")}"]`);
    await tabTo(page, page.locator("[role=tablist]").filter({ has: tab }).locator("[role=tab][tabindex='0'], [role=tab][aria-selected=true]").first());
    for (let i = 0; i < 6 && (await tab.getAttribute("aria-selected")) !== "true"; i++) await page.keyboard.press("ArrowRight");
    await expect(tab).toHaveAttribute("aria-selected", "true");
  }
  await tabTo(page, summary);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Kriteriji ocjenjivanja" })).toBeVisible();
}

test("the rubric and the working grade are entered with the keyboard alone and the focus is never lost", async ({ page }, info) => {
  const puts: { id: string; level: number | null; note: string | null }[] = [];
  const grades: { grade: string }[] = [];
  const entry = { id: "00000000-0000-4000-8000-000000089001", grade: "4", previousGrade: null, reason: null, published: false, justificationId: null,
    authorId: "00000000-0000-4000-8000-000000089002", recordedAt: "2026-12-01T10:00:00.000Z" };
  await openRubric(page, puts);
  await page.route(`**/api/v1/teacher/works/${documentId}/grade`, (route) => {
    const put = route.request().method() === "PUT";
    if (put) grades.push(route.request().postDataJSON() as { grade: string });
    return route.fulfill({ json: { official: false, current: put ? entry : null, shown: null, history: put ? [entry] : [] } });
  });
  const rubric = page.getByRole("region", { name: "Kriteriji ocjenjivanja" });
  await axe(page, info, "ocjenjivanje-prazno");
  const first = rubric.getByRole("group", { name: TITLES[0] }).getByRole("radio", { checked: true });
  // An unmarked criterion has "Bez oznake" checked, the one Tab stop of the group; the arrows go on from it.
  await tabTo(page, first);
  for (let c = 0; c < TITLES.length; c++) {
    const group = rubric.getByRole("group", { name: TITLES[c] });
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await tabTo(page, rubric.getByLabel(`Bilješka za kriterij ${TITLES[c]}`));
    await page.keyboard.type(`Ogledna bilješka ${c + 1}.`);
    await page.keyboard.press("Tab");
    const save = rubric.getByRole("listitem").nth(c).getByRole("button", { name: "Spremi", exact: true });
    await expect(save).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(rubric.getByRole("listitem").nth(c).getByText("Spremljeno na poslužitelju.")).toBeVisible();
    // The place is kept: the next Tab goes on from this criterion, not from the top of the page.
    await expect(save).toBeFocused();
    if (c + 1 < TITLES.length) {
      const next = rubric.getByRole("group", { name: TITLES[c + 1] }).getByRole("radio", { checked: true });
      await tabTo(page, next);
    }
  }
  expect(puts).toEqual(TITLES.map((_, i) => ({ id: `k${i}`, level: 1, note: `Ogledna bilješka ${i + 1}.` })));
  // The working grade follows in the same group of tools.
  const grade = page.getByRole("region", { name: "Radna ocjena" });
  await tabTo(page, grade.getByRole("radio").first());
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(grade.getByRole("radio", { name: "4 (vrlo dobar)" })).toBeChecked();
  const saveGrade = grade.getByRole("button", { name: "Spremi ocjenu" });
  await tabTo(page, saveGrade);
  await page.keyboard.press("Enter");
  await expect(grade.getByText("Ocjena je spremljena na poslužitelju.")).toBeVisible();
  await expect(saveGrade).toBeFocused();
  expect(grades.map((g) => g.grade)).toEqual(["4"]);
  await axe(page, info, "ocjenjivanje-oznaceno");
});
