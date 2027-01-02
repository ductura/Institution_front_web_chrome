import { teacherLiveHeaders } from "./fixtures/submitted-work";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "./fixtures/test";

import type ContractVectors from "../../../src/client/migration-contract-vectors.generated.json";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { REVISION_ZERO_JCS } from "../../editor-core/src/document/document/revision-zero";
import { mentorWorkHr } from "../../../src/components/editor/mentor/work-state/messages.hr";
import { consultationMessages } from "../../../src/components/teacher/consultation-records/messages.hr";
import { teacherCommentsMessages as comments } from "../src/host/teacher/comments/messages.hr";
import { mobileReviewMessages as mobile } from "../src/host/teacher/mobile-review/messages.hr";
import { n11Messages as comparison } from "../src/host/teacher/n11/messages.hr";
import { messagesHr as t } from "../../../src/lib/i18n/messages.hr";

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
const receiptPath = `/api/v1/teacher/assignments/${assignmentId}/students/${studentId}/submission`;
const consultationPath = `/api/v1/works/${documentId}/consultation-records`;
const text = "Ogledni odlomak o gradskim vrtovima. Nadkompostiranjeigradskihvrtovanaoglednomkvartu"
  + "nadkompostiranjeigradskihvrtovanaoglednomkvartu i još nekoliko riječi da redak prijeđe širinu zaslona.";
const manuscript = JSON.parse(REVISION_ZERO_JCS);
manuscript.nodes[0].children = [{ type: "text", marks: [], text }];
const snapshot = canonicalizeJcs(manuscript);
const etag = `"${createHash("sha256").update(snapshot).digest("hex")}"`;

async function fakeServer(page: Page, initial: 200 | 401 | 503 = 200, liveRevision = 1) {
  let access = initial;
  const seen: string[] = [];
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    seen.push(url.pathname);
    switch (url.pathname) {
      case "/api/v1/me": return route.fulfill({ json: profileBody });
      case "/api/v1/teacher/access": return route.fulfill({ status: access,
        json: access === 200 ? { access: "allowed", scope: "a".repeat(64) }
          : { error: access === 401 ? "unauthorized" : "unavailable" } });
      case "/api/v1/teacher/courses": return route.fulfill({ json: { courses: [] } });
      // WEB-1804: the host reads the saved interface language once signed in; none is saved here.
      case "/api/v1/profile/interface-locale": return route.fulfill({ json: { locale: null } });
      case "/api/v1/auth/login": return route.fulfill({ contentType: "text/html", body: "<p>Lažni AAI@EduHr</p>" });
      case `/api/v1/teacher/works/${documentId}/live`: return route.fulfill({
        contentType: "application/json", body: snapshot, headers: teacherLiveHeaders(etag, liveRevision, liveRevision),
      });
      // WEB-2151: the work page also reads the revision requests; none exist for this work.
      case "/api/v1/revision-requests/list": return route.fulfill({ json: { requests: [] } });
      case "/api/v1/process-summary": return route.fulfill({ status: 404, json: { error: "not_found" } });
      // WEB-2157 (#410): the N-10 summary page also reads its details; no summary exists for this work either.
      case "/api/v1/process-summary/details": return route.fulfill({ status: 404, json: { error: "not_found" } });
      case "/api/v1/comments/list": return route.fulfill({ json: { comments: [{
        threadId: "00000000-0000-4000-8000-000000000001", commentId: "00000000-0000-4000-8000-000000000001",
        position: 1, authorRole: "teacher", isOwn: true, body: "Ogledni komentar mentora uz ovaj odlomak.",
        anchor: { nodeId: "n1", start: 0, end: 10, quote: text.slice(0, 10) }, state: "open",
        createdWindow: "2026-11-20T12:00:00.000Z", deletedWindow: null }] } });
      case "/api/v1/evidence/replay": return route.fulfill({ json: {
        replayFormat: "ductus-evidence-replay-v1", segmentCount: 0, head: null,
        from: 0, next: null, startDocument: null, segments: [], resumeDocuments: {},
      } });
      case `/api/v1/teacher/works/${documentId}`: return route.fulfill({ json: workBody });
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


test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

test("mentor reads the work and its comments at 360 px without sideways scrolling", async ({ page }) => {
  await fakeServer(page);
  await page.goto(work);
  await expect(page.getByText(text)).toBeVisible();
  await expect(page.getByText("Ogledni komentar mentora uz ovaj odlomak.")).toBeVisible();
  const overflow = () => page.evaluate(() => ({
    page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    body: document.body.scrollWidth - document.documentElement.clientWidth,
  }));
  expect(await overflow()).toEqual({ page: 0, body: 0 });
  expect(await page.locator("[contenteditable=true], [contenteditable=''], textarea[name=text]").count()).toBe(0);
  await expect(page.getByRole("region", { name: mobile.region })).toBeVisible();
  await expectTargets(page);
  // The comment form (the only place text is typed) keeps the same guarantees.
  await page.getByText(text).evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  });
  await expect(page.getByRole("form", { name: t.teacherComments.newTitle })).toBeVisible();
  expect(await overflow()).toEqual({ page: 0, body: 0 });
  await expectTargets(page);
});

// IDE-T7: the comment actions and the comparison of two sent versions work on the phone; grading stays with the teacher.
test("mentor answers and resolves a comment and reads a comparison at 390 px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await fakeServer(page, 200, 2);
  const sent = (revision: number) => ({
    kind: "submission", revision, savedMinute: `2026-11-2${revision}T12:00:00.000Z`, afterDeadline: false,
  });
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/versions")) return route.fulfill({ json: { versions: [sent(2), sent(1)], nextBeforeRevision: null } });
    if (path.endsWith("/compare")) return route.fulfill({ json: { from: 1, to: 2, blocks: [
      { kind: "paragraph", change: "removed", text: "Zastarjelo." },
      { kind: "paragraph", change: "added", text },
    ] } });
    if (path.endsWith("/comments/reply")) return route.fulfill({ json: { id: "00000000-0000-4000-8000-000000000002" } });
    if (path.endsWith("/comments/resolve")) return route.fulfill({ status: 204 });
    return route.fallback();
  });
  const post = (end: string) => page.waitForRequest((r) => r.method() === "POST" && new URL(r.url()).pathname.endsWith(end));
  await page.goto(work);
  await page.getByRole("button", { name: comments.reply }).tap();
  await page.getByRole("textbox", { name: comments.replyLabel }).fill("Ogledni odgovor.");
  const replied = post("/comments/reply");
  await page.getByRole("button", { name: comments.sendReply }).tap();
  expect((await replied).postData()).toContain("Ogledni odgovor.");
  await expect(page.getByRole("textbox", { name: comments.replyLabel })).toBeHidden();
  const resolved = post("/comments/resolve");
  await page.getByRole("button", { name: comments.resolve }).tap();
  await resolved;
  await expect(page.getByRole("alert").filter({ hasText: /nije/ })).toHaveCount(0);
  await page.getByRole("link", { name: comparison.title }).first().tap();
  await expect(page.locator("del").filter({ hasText: "Zastarjelo" }).first()).toBeVisible();
  await expect(page.locator("ins").filter({ hasText: "Nadkompostiranje" }).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

async function expectTargets(page: Page) {
  const small = await page.evaluate(() => {
    const controls = document.querySelectorAll<HTMLElement>("a[href], button, input:not([type=hidden]), textarea, select, summary, [role=button]");
    return [...controls].flatMap((el) => {
      // A checkbox or radio inside its own label (the @ductura/ui Checkbox, WEB-05) is tapped through that label,
      // so the label is the target that must reach 24 px; the box itself only draws the state. Any other input
      // (text, search, ...) is the target itself and is measured as such.
      const wrapping = el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")
        ? [...(el.labels ?? [])].find((label) => label.contains(el))
        : undefined;
      const box = (wrapping ?? el).getBoundingClientRect();
      if (box.width === 0 && box.height === 0) return [];
      return box.width < 24 || box.height < 24
        ? [`${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 30)}" ${Math.round(box.width)}x${Math.round(box.height)}`]
        : [];
    });
  });
  expect(small).toEqual([]);
}
