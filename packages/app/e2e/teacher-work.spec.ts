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
  await frame.getByRole("button", { name: "Nastavnik", exact: true }).click();
  await frame.getByRole("button", { name: "Alati aplikacije" }).click();
  await expect(page.getByRole("searchbox", { name: "Pretraži sve alate" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  expect(seen).not.toContain("/api/v1/comments/create");
});

test("the example chooser returns to a private blind review and passes only a confirmed draft to the native form", async ({ page }) => {
  const { seen } = await fakeServer(page);
  await page.goto(work);
  await expect(page.getByText(comments.empty)).toBeVisible();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  await studio.getByRole("searchbox").fill("13");
  await studio.getByRole("searchbox").press("Enter");
  const note = "Koje je obilježje zajedničko svim vrtovima?";
  await studio.locator("#as-blind-note").fill(note);
  await studio.getByRole("button", { name: "Nastavnik", exact: true }).click();
  const example = studio.getByRole("button", { name: "Ogledni rad s obje uloge" });
  for (const escape of [true, false]) {
    await example.click();
    const back = page.getByRole("button", { name: "Natrag u Studio" });
    await expect(back).toBeVisible();
    if (escape) await back.press("Escape");
    else await back.click();
    await expect(example).toBeFocused();
    await expect(studio.locator("#as-blind-note")).toHaveValue(note);
  }
  await studio.locator("[data-do=as-blind-draft]").click();
  await studio.locator("[data-do=as-blind-publish]").click();
  const form = page.getByRole("form", { name: comments.newTitle });
  await expect(form.getByRole("textbox", { name: comments.newLabel, exact: true })).toHaveValue(note);
  await expect(form).toContainText(text);
  expect(seen).not.toContain("/api/v1/comments/create");
});

test("sentence focus returns to the verified paper and a defence question quotes the selected sentence", async ({ page }) => {
  const { seen } = await fakeServer(page);
  const second = "Uzorak obuhvaća četiri vrta.";
  const data = JSON.parse(snapshot);
  data.nodes[0].children[0].text = text + " " + second;
  const body = canonicalizeJcs(data);
  await page.route("**/api/v1/live/" + documentId, (route) => route.fulfill({
    contentType: "application/json", body, headers: { etag: '"' + createHash("sha256").update(body).digest("hex") + '"' },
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
  await studio.getByRole("button", { name: "Označi rečenicu 2" }).click();
  await studio.locator("#cm-question").fill(question);
  await studio.getByRole("button", { name: "Prenesi pitanje u komentar" }).click();
  const form = page.getByRole("form", { name: comments.newTitle });
  await expect(form.getByRole("textbox", { name: comments.newLabel, exact: true })).toHaveValue(question);
  await expect(form).toContainText(second);
  await expect(form).not.toContainText(text);
  expect(seen).not.toContain("/api/v1/comments/create");
});

test("a teacher previews a defence question and receives a student's cited response in the open Studio", async ({ page }) => {
  await fakeServer(page);
  const repeated = text + " " + text;
  const data = JSON.parse(snapshot);
  data.nodes[0].children[0].text = repeated;
  const body = canonicalizeJcs(data);
  await page.route("**/api/v1/live/" + documentId, route => route.fulfill({
    contentType: "application/json", body, headers: { etag: '"' + createHash("sha256").update(body).digest("hex") + '"' },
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
  rows.push({ ...common, anchor: null, state: "answered", position: 2, commentId: "00000000-0000-4000-8000-000000000002",
    authorRole: "student", isOwn: false, body: "Dokaz iz rada, odlomak 1, znak " + (text.length + 2) + "\n„Izmišljeni odlomak”\n\nObrazloženje\n" + answer });
  await expect(studio.getByText(answer)).toBeVisible({ timeout: 15000 });
  await expect(studio.locator(".cm-root .d-quote").filter({ hasText: /^Izmišljeni odlomak$/ })).toBeVisible();
  const proof = studio.locator(".cm-root .cm-grid > div .cm-marked").filter({ hasText: repeated }).first();
  await expect(proof.locator("mark")).toHaveText("Izmišljeni odlomak");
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
    await studio.getByRole("button", { name: "Nastavnik", exact: true }).click();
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
  await expect(studio.getByText(/Student će ih vidjeti tek kad ih preneseš u komentar/)).toBeVisible();
  await studio.getByRole("button", { name: "Prikaži studentu", exact: true }).click();
  await expect(studio.getByText(/Prijedlozi su privatni/)).toBeVisible();
  expect(seen).not.toContain("/api/v1/comments/create");
  await studio.getByRole("button", { name: "Prenesi oba prijedloga u komentar" }).click();
  const form = page.getByRole("form", { name: comments.newTitle });
  await expect(form.getByRole("textbox", { name: comments.newLabel, exact: true })).toHaveValue(
    "Odabir uzorka\nA) Opiši dva vrta.\nB) Usporedi četiri vrta.\nKoji smjer biraš i zašto?");
  expect(seen).not.toContain("/api/v1/comments/create");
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
  await page.route("**/api/v1/live/*", route => route.fulfill({
    contentType: "application/json", body: snapshot, headers: { etag, "ductus-live-state": "submitted" },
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
    expect(route.request().postDataJSON()).toEqual({ kind: "decision", state: "accepted" });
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
  await shared.locator("summary").first().click();
  await expect(shared.getByText("Vrati na doradu", { exact: true })).toBeDisabled();
  await shared.getByText("Prihvati stavku").click();
  await expect(shared).toContainText("1 od 2 riješeno");
  expect(await shared.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test("the signed submission shows its own paragraph total without requesting a comparison", async ({ page }) => {
  const { seen } = await fakeServer(page);
  await page.route("**/api/v1/live/*", route => route.fulfill({
    contentType: "application/json", body: snapshot, headers: { etag, "ductus-live-state": "submitted" },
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
  await page.getByRole("button", { name: /^Verzija 7/ }).click();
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
  await studio.getByRole("button", { name: "Sastavi slajd" }).click();
  await studio.locator("[data-do=cm-whole]").click();
  await studio.locator("#cm-caption").fill("Vrtovi u gradu");
  await studio.locator("#cm-theme").selectOption("night");
  await studio.locator("#cm-notes").fill(note);
  await studio.locator("[data-do=cm-save-slide]").click();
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
  await studio.getByRole("button", { name: "Pitanje o ovom slajdu" }).click();
  await expect(studio.locator("#cm-copy mark")).toHaveText(text);
  await expect(studio.locator("#cm-question")).toHaveValue("");
  await studio.getByRole("button", { name: "Zatvori Studio" }).click();
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  expect(seen).not.toContain("/api/v1/comments/create");
});

test("the literature matrix imports only sources from the reviewed submission", async ({ page }) => {
  const { seen } = await fakeServer(page);
  const title = "Izmišljeni vodič kroz gradske vrtove";
  const record = { id: "00000000-0000-4000-8000-0000000000a2", title, type: "book",
    authors: [{ kind: "organization", name: "Izmišljena udruga" }], year: 2024, place: "Zagreb", publisher: "Probni nakladnik" };
  const body = canonicalizeJcs({ ...manuscript, schemaVersion: 3, sources: [record] });
  await page.route("**/api/v1/live/*", route => route.fulfill({
    contentType: "application/json", body, headers: {
      etag: '"'+createHash("sha256").update(body).digest("hex")+'"', "ductus-live-state": "submitted",
    },
  }));
  await page.goto(work);
  await expect(page.getByRole("button", { name: /^Verzija 1.*Potvrda V7/ })).toBeVisible();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  const studio = page.frameLocator('iframe[title="Ductura Studio"]');
  await studio.getByRole("searchbox").fill("43");
  await studio.getByRole("searchbox").press("Enter");
  await expect(studio.locator(".d-content")).toContainText(title);
  await expect(studio.locator(".d-content")).toContainText("Izmišljena udruga");
  await expect(studio.locator(".d-content")).not.toContainText(record.publisher);
  expect(seen.some(path => path.includes("/versions/7"))).toBe(false);
  expect(await studio.locator("body").evaluate(() =>
    (window as unknown as { D30: { host: { read(): { version: string } } } }).D30.host.read().version)).toBe("V1");
});

test("Studio retries an offline first read and hydrates a clean frame on reopening", async ({ page }) => {
  await fakeServer(page);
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
  const { seen } = await fakeServer(page);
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
  await expect(studio.locator("#cm-question")).toHaveValue("Kako je odabran uzorak?");
  expect(seen).not.toContain("/api/v1/comments/create");
});

test.describe("Touch navigation", () => {
  test.use({ hasTouch: true, isMobile: true });
  test("mentor on a phone switches views without changing roles and opens replay for the selected paragraph", async ({ page }) => {
    const { seen } = await fakeServer(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(work);
    const manuscript = page.getByRole("textbox", { name: "Tekst rada" });
    await expect(manuscript).toContainText(text);
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    for (const [width, height] of [[390,844],[844,390],[320,568],[568,320],[1440,900]] as const) {
      await page.setViewportSize({ width, height });
      await expect(button("Studio")).toBeInViewport({ ratio: 0.99 });
      await expect(button("Prikaz studenta")).toBeInViewport({ ratio: 0.99 });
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
    await iframe.getByRole("button", { name: "Nastavnik", exact: true }).tap();
    await iframe.locator("[data-sys=replay]").tap();
    const picker = page.getByRole("combobox", { name: "Odlomak" });
    await expect(picker).toBeVisible();
    await picker.selectOption({ index: 1 });
    const selected = await picker.inputValue();
    const jump = page.getByRole("link", { name: "Reproduciraj odlomak" });
    await expect(jump).toBeInViewport();
    await page.screenshot({path: "test-results/editor-roles/studio-390.jpg", quality: 90, animations: "disabled", caret: "hide"});
    await jump.tap();
    await expect(page).toHaveURL(work + "/reprodukcija?iz=studio&odlomak=" + encodeURIComponent(selected));
    await expect(page.getByText(replay.empty)).toBeVisible();
    expect(seen).not.toContain("/api/v1/comments/create");
  });
});

test("mobile revision plan compares the original paragraph and keeps the reply out of student instructions", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await fakeServer(page);
  const old = JSON.parse(snapshot);
  const quote = "Izmišljeni odlomak o školskim vrtovima.";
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
  await page.route("**/api/v1/live/*", route => route.fulfill({
    contentType: "application/json", body: snapshot, headers: { etag, "ductus-live-state": "submitted" },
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
