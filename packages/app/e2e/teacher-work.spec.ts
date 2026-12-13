import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { axe } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";

import type ContractVectors from "../../../src/client/migration-contract-vectors.generated.json";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { REVISION_ZERO_JCS } from "../../editor-core/src/document/document/revision-zero";
import { mentorWorkHr } from "../../../src/components/editor/mentor/work-state/messages.hr";
import { messagesHr as t } from "../../../src/lib/i18n/messages.hr";
import { n07Messages } from "../src/host/teacher/n07/messages.hr";
import { preSubmitMessages } from "../src/host/teacher/pre-submit/messages.hr";
// The host's own N-08 comments panel (WEB-2154), N-09 replay page (WEB-2159), N-10 summary page (WEB-2157), N-12 consultations (#398) and N-06 frame (WEB-2150) texts.
import { teacherCommentsMessages as comments } from "../src/host/teacher/comments/messages.hr";
import { n09Messages as replay } from "../src/host/teacher/n09/messages.hr";
import { n10Messages as summary } from "../src/host/teacher/n10/messages.hr";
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
  studentName: "Iva Izmišljena", prevDocumentId: null, nextDocumentId: null,
};
const profile = vectors.find((v) => v.route === "profile.me.get" && v.name === "teacher-without-name")!.response.body;
const profileBody = { ...profile, roles: ["teacher"] };
const originNothingRecorded = vectors.find((v) => v.route === "work.origin-composition.get" && v.name === "nothing-recorded")!.response.body;
const path = `/nastavnik/rad/${encodeURIComponent(documentId)}`;
const work = `/aplikacija${path}`;
const receiptPath = `/api/v1/teacher/assignments/${assignmentId}/students/${studentId}/submission`;
const consultationPath = `/api/v1/works/${documentId}/consultation-records`;
const text = "Izmišljeni odlomak o gradskim vrtovima.";
const manuscript = JSON.parse(REVISION_ZERO_JCS);
manuscript.nodes[0].children = [{ type: "text", marks: [], text }];
const snapshot = canonicalizeJcs(manuscript);
const etag = `"${createHash("sha256").update(snapshot).digest("hex")}"`;

async function fakeServer(page: Page, initial: 200 | 401 | 503 = 200, courses: readonly unknown[] = []) {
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
      case `/api/v1/live/${documentId}`: return route.fulfill({
        contentType: "application/json", body: snapshot, headers: { etag },
      });
      // WEB-2151: the work page also reads the revision requests; none exist for this work.
      case "/api/v1/revision-requests/list": return route.fulfill({ json: { requests: [] } });
      case "/api/v1/process-summary": return route.fulfill({ status: 404, json: { error: "not_found" } });
      // WEB-2157 (#410): the N-10 summary page also reads its details; no summary exists for this work either.
      case "/api/v1/process-summary/details": return route.fulfill({ status: 404, json: { error: "not_found" } });
      case "/api/v1/comments/list": return route.fulfill({ json: { comments: [] } });
      case "/api/v1/evidence/replay": return route.fulfill({ json: {
        replayFormat: "ductus-evidence-replay-v1", segmentCount: 0, head: null,
        from: 0, next: null, startDocument: null, segments: [], resumeDocuments: {},
      } });
      case `/api/v1/teacher/works/${documentId}`: return route.fulfill({ json: workBody });
      case receiptPath: return route.fulfill({ json: signed });
      case consultationPath: return route.fulfill({ json: { records: [] } });
      // WEB-2158 (#407): Karta podrijetla reads work.origin-composition.get ("nothing-recorded" vector).
      case `/api/v1/works/${documentId}/origin-composition`: return route.fulfill({ json: originNothingRecorded });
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

test("teacher opens the live text, replay, signed receipt and consultations under the same base", async ({ page }) => {
  const { seen } = await fakeServer(page);
  await page.goto(work);
  await expect(page.getByText(text)).toBeVisible();
  await expect(page.getByRole("heading", { name: t.comments.title })).toBeVisible();
  await page.getByText(mentorWorkHr.mentor, { exact: true }).click();
  await expect(page.getByRole("link", { name: mentorWorkHr.receipt, exact: true })).toHaveAttribute("href", `${work}/predaja`);
  // Daniel 9. 12.: the replay is linked once, in the N-06 frame's navigation.
  await page.getByRole("navigation", { name: frame.linksLabel }).getByRole("link", { name: frame.linkReplay, exact: true }).click();
  await expect(page).toHaveURL(`${work}/reprodukcija`);
  await expect(page.getByText(replay.empty)).toBeVisible();
  await page.getByRole("link", { name: consultationMessages.backToWork }).click();
  await page.getByRole("link", { name: t.receipt.title }).click();
  await expect(page).toHaveURL(`${work}/predaja`);
  await expect(page.getByText("Iva Izmišljena")).toBeVisible();
  await expect(page.getByText(/\bPredano\b/)).toBeVisible();
  // N-07 (WEB-2155): "Prije predaje" links to the N-10 summary page (WEB-2157, #410), its own page under the work.
  await expect(page.getByRole("link", { name: preSubmitMessages.fullSummary, exact: true })).toHaveAttribute("href", `${work}/sazetak`);
  await page.getByRole("link", { name: preSubmitMessages.fullSummary, exact: true }).click();
  await expect(page).toHaveURL(`${work}/sazetak`);
  await expect(page.getByRole("heading", { level: 1, name: summary.title })).toBeVisible();
  await page.getByRole("link", { name: summary.backToWork }).click();
  await expect(page).toHaveURL(work);
  // WEB-2150 (#385): the N-06 frame names the same views in its own navigation.
  await page.getByRole("navigation", { name: frame.linksLabel }).getByRole("link", { name: consultationMessages.title, exact: true }).click();
  await expect(page).toHaveURL(`${work}/konzultacije`);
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
    id: "00000000-0000-4000-8000-0000000000c1", name: "Izmišljeni kolegij", academicYear: "2026/2027", aiPolicy: "partially_allowed",
    assignments: [{
      id: workBody.assignmentId, title: "Izmišljeni seminar o vrtovima", workType: "seminar_paper",
      opensAt: "2026-10-01T08:00:00.000Z", dueAt: "2026-11-20T22:59:00.000Z", currentVersion: 1, enrolledStudents: 1,
    }],
  };
  const { seen } = await fakeServer(page, 200, [course]);
  const line = "Iva Izmišljena, Seminarski rad „Izmišljeni seminar o vrtovima”";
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
  await expect(page.getByRole("heading", { level: 1, name: `Iva Izmišljena, ${frame.workKind}` })).toBeVisible();
  await page.goto(`${work}/reprodukcija`);
  await expect(page.getByText(`Iva Izmišljena, ${frame.workKind}`, { exact: true })).toBeVisible();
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
  await expect(page.getByRole("main").getByRole("alert").filter({ hasText: n07Messages.error })).toBeVisible();
  failReceipt = false;
  await page.getByRole("button", { name: n07Messages.retry }).click();
  await expect(page.getByText(/\bPredano\b/)).toBeVisible();
});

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
    await expect(page.getByText(comments.empty)).toBeVisible();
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
  const paragraph = page.getByText(text, { exact: true });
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
  await frame.getByRole("button", { name: "Alati aplikacije" }).click();
  await expect(page.getByRole("searchbox", { name: "Pretraži sve alate" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  expect(seen).not.toContain("/api/v1/comments/create");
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
  await studio.getByRole("button", { name: "Spremi prijedloge" }).click();
  await studio.getByRole("button", { name: "Prenesi oba prijedloga u komentar" }).click();
  const form = page.getByRole("form", { name: comments.newTitle });
  await expect(form.getByRole("textbox", { name: comments.newLabel, exact: true })).toHaveValue(
    "Odabir uzorka\nA) Opiši dva vrta.\nB) Usporedi četiri vrta.\nKoji smjer biraš i zašto?");
  expect(seen).not.toContain("/api/v1/comments/create");
});
