import { installJournalFixture } from "./fixtures/journal";
// The same exchange as INT-04, with both workspaces already open in isolated
// browser contexts. Only the institution's responses are shared between them.
import { startWithEditorPanel } from "./open-editor-panel";
import { editorPanelLayoutsHr } from "../../../src/lib/i18n/messages.hr";
import { commentsHr as studentText } from "../src/host/editor/comments/messages.hr";
import { teacherCommentsMessages as teacherText } from "../src/host/teacher/comments/messages.hr";
import { ZIVI_ETAG, ZIVI_TEKST } from "../test-fakes/viz-nastavnik";
import { DOKUMENT_T1, REVIZIJA_T1 } from "../test-fakes/viz-predaja";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { skipGuide } from "./fixtures/guide";
import { teacherLiveHeaders } from "./fixtures/submitted-work";
import { BLOCK_SHELL_WORKER } from "./fixtures/shell-worker";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const paragraph = ZIVI_TEKST.nodes[0]!;
const quote = paragraph.children[0]!.text;
const threadId = "00000000-0000-4000-8000-0000000000a1";
const replyId = "00000000-0000-4000-8000-0000000000a2";
const question = "Možete li navesti primjer na kraju odlomka?";
const answer = "Dodat ću primjer gradskog vrta.";

const followUp = "Navedite i kako se vrt navodnjava.";
const studentQuestion = "Trebam li ovdje dodati primjer?";
const mentorAnswer = "Da, navedite jedan primjer.";

function institution(author: "teacher" | "student" = "teacher") {
  const responder = author === "teacher" ? "student" : "teacher";
  let confirmed = false;
  const server = generatedServer("puno");
  let posted: { body: string; anchor: unknown; revision?: number } | undefined;
  let reply: { body: string } | undefined;

  return async (page: Page, role: "teacher" | "student") => {
    await page.clock.install({ time: new Date(FIKSNI_DATUM) });
    await page.route("**/api/v1/**", async (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      // The teacher reviews the returned P1 while the student edits a private working copy.
      if (path === `/api/v1/teacher/works/${DOKUMENT_T1}/live`) {
        if (role !== "teacher") return route.fulfill({ status: 404, json: { error: "not_found" } });
        const headers = teacherLiveHeaders(ZIVI_ETAG, REVIZIJA_T1);
        return req.headers()["if-none-match"] === ZIVI_ETAG ? route.fulfill({ status: 304, headers }) : route.fulfill({
          contentType: "application/json", body: JSON.stringify(ZIVI_TEKST), headers,
        });
      }
      if (role === "teacher" && path === `/api/v1/works/${DOKUMENT_T1}/versions`) return route.fulfill({ json: {
        versions: [{ kind: "submission", revision: REVIZIJA_T1, savedMinute: FIKSNI_DATUM, afterDeadline: false }],
        nextBeforeRevision: null,
      } });
      if (req.method() === "POST" && path === "/api/v1/comments/create") {
        expect(role).toBe(author);
        expect(posted).toBeUndefined();
        const input = req.postDataJSON();
        expect(input).toMatchObject({
          documentId: DOKUMENT_T1, body: author === "teacher" ? question : studentQuestion,
          anchor: { nodeId: paragraph.id, quote },
        });
        // Only the teacher posts against a named revision. Student questions
        // refer to the current text and carry their anchor without a revision.
        if (author === "teacher") expect(input.revision).toBe(REVIZIJA_T1);
        else expect(input).not.toHaveProperty("revision");
        posted = input;
        return route.fulfill({ json: { id: threadId } });
      }
      if (req.method() === "POST" && path === "/api/v1/comments/reply") {
        if (author === "teacher" && role === "teacher") {
          expect(reply).toBeDefined();
          expect(confirmed).toBe(false);
          expect(req.postDataJSON()).toMatchObject({ threadId, body: followUp });
          confirmed = true;
          return route.fulfill({ json: { id: "00000000-0000-4000-8000-0000000000a3" } });
        }
        expect(role).toBe(responder);
        expect(posted).toBeDefined();
        expect(reply).toBeUndefined();
        const input = req.postDataJSON();
        expect(input).toMatchObject({ threadId, body: responder === "student" ? answer : mentorAnswer });
        reply = input;
        return route.fulfill({ json: { id: replyId } });
      }
      if (req.method() === "POST" && path === "/api/v1/comments/list") {
        expect(req.postDataJSON()).toMatchObject({ documentId: DOKUMENT_T1 });
        if (!posted) return route.fulfill({ json: { comments: [] } });
        const common = { threadId, state: reply ? "answered" : "open", revision: posted.revision, deletedWindow: null };
        const comments = [{
          ...common, position: 1, commentId: threadId, authorRole: author, isOwn: role === author,
          body: posted.body, anchor: posted.anchor, createdWindow: "2026-11-04T10:00:00.000Z",
        }];
        if (reply) comments.push({
          ...common, position: 2, commentId: replyId, authorRole: responder, isOwn: role === responder,
          body: reply.body, anchor: null, createdWindow: "2026-11-04T10:05:00.000Z",
        });
        if (confirmed) comments.push({
          ...common, position: 3, commentId: "00000000-0000-4000-8000-0000000000a3",
          authorRole: "teacher", isOwn: role === "teacher", body: followUp,
          anchor: null, createdWindow: "2026-11-04T10:10:00.000Z",
        });
        return route.fulfill({ json: { comments } });
      }
      const result = server.answer(role, req.method(), path, req.postData());
      if (result === "hang") return;
      if (path === `/api/v1/teacher/works/${DOKUMENT_T1}` && result.status === 200) {
        return route.fulfill({ json: { ...JSON.parse(result.body!), state: "nije_predano" } });
      }
      // The current institution also includes these optional profile fields.
      // The teacher access check reads this response through the strict API client.
      if (path === "/api/v1/me") {
        return route.fulfill({ json: { ...JSON.parse(result.body!), unit: null, mentorshipEligible: false, operator: false, appAdmin: false } });
      }
      // The generated open and live vectors normally have different sample texts.
      if (path === "/api/v1/evidence/open") {
        const opened = JSON.parse(result.body!);
        expect(opened).toMatchObject({ documentId: DOKUMENT_T1, currentRevision: REVIZIJA_T1, submitted: false });
        return route.fulfill({ json: {
          ...opened, document: Buffer.from(JSON.stringify(ZIVI_TEKST)).toString("base64"), documentHash: ZIVI_ETAG.slice(1, -1),
        } });
      }
      return route.fulfill(result);
    });
  };
}

for (const layout of ["desktop", "phone", "both phones"] as const) {
const mobile = layout !== "desktop";
const both = layout === "both phones";
test.describe(() => {
if (both) test.use({ hasTouch: true });
test(`an anchored teacher comment and the student's reply reach both open workspaces without a reload (${layout})`, async ({
  page: student, browser, baseURL,
}) => {
  test.setTimeout(60_000);
  const viewport = { width: 1440, height: 900 };
  const connect = institution();
  const context = await browser.newContext({ baseURL, viewport: both ? { width: 390, height: 844 } : viewport, hasTouch: both, ...BLOCK_SHELL_WORKER });
  await installJournalFixture(context);
  try {
    await student.setViewportSize(mobile ? { width: 390, height: 844 } : viewport);
    await connect(student, "student");
    // The first tour can arrive after the editor is already visible on a cold load.
    const guide = student.locator('[role="dialog"][aria-labelledby="tour-title"]');
    await student.addLocatorHandler(guide, async () => {
      await guide.getByRole("button", { name: "Preskoči vodič", exact: true }).click();
    }, { times: 1 });
    await startWithEditorPanel(student);
    await student.goto(`/aplikacija/student/radni-prostor/${T1}`);
    await expect(student.locator(".ProseMirror").first()).toContainText(quote);
    if (mobile) await student.locator('[data-student-dock=""] [data-dock="mentor"]').click();
    const commentsTab = student.getByRole("tab", { name: editorPanelLayoutsHr.groups.comments, exact: true });
    if (!mobile || await commentsTab.isVisible()) await commentsTab.click();
    if (!mobile) await expect(commentsTab).toHaveAttribute("aria-selected", "true");
    const panel = student.locator("[data-comments-root]");
    await expect(panel.getByText(studentText.emptyAsk, { exact: true })).toBeVisible();

    const teacher = await context.newPage();
    await connect(teacher, "teacher");
    await teacher.goto(`/aplikacija/nastavnik/rad/${DOKUMENT_T1}`);
    if (!both) await expect(teacher.getByText(teacherText.empty)).toBeVisible();
    const passage = teacher.locator(`[data-readonly-sheet] [data-node-id="${paragraph.id}"]`);
    await expect(passage).toBeVisible();
    await expect(passage).toHaveText(quote);
    await passage.scrollIntoViewIfNeeded();
    // ReadOnlySheetText reads the live DOM range on release. Keep both ends
    // inside this paragraph and release before another render can replace it.
    const selected = await passage.evaluate((element, touch) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      const text = selection.toString();
      element.dispatchEvent(touch
        ? new TouchEvent("touchend", { bubbles: true })
        : new MouseEvent("mouseup", { bubbles: true }));
      return text;
    }, both);
    expect(selected).toBe(quote);
    if (both) {
      const dock = teacher.locator('[data-student-dock=""]');
      await expect(dock.getByRole("button", { name: "Komentar", exact: true })).toBeVisible();
      await dock.getByRole("button", { name: "Komentari", exact: true }).tap();
      await expect(teacher.getByRole("tab", { name: "Komentari", exact: true })).toHaveAttribute("aria-selected", "true");
    }
    const form = teacher.getByRole("form", { name: teacherText.newTitle });
    await expect(form.locator("blockquote")).toHaveText(quote);
    await expect(form).toContainText(teacherText.revision.replace("{n}", String(REVIZIJA_T1)));
    await form.getByRole("textbox", { name: teacherText.newLabel, exact: true }).fill(question);
    await form.getByRole("button", { name: teacherText.newSubmit }).click();
    const thread = teacher.locator('[data-thread-number="1"]');
    await expect(thread).toContainText(question);

    await student.bringToFront();
    const card = panel.locator("[data-cid]").filter({ hasText: question });
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(card).toContainText(quote);
    await card.getByRole("button", { name: studentText.reply, exact: true }).click();
    await card.getByRole("textbox", { name: studentText.replyLabel }).fill(answer);
    if (mobile) {
      const send = card.getByRole("button", { name: studentText.send, exact: true });
      await expect.poll(() => send.evaluate(button => {
        const rect = button.getBoundingClientRect();
        return button.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.bottom - 3));
      })).toBe(true);
    }
    if (both) {
      const field = card.getByRole("textbox", { name: studentText.replyLabel });
      // A broken connection must keep the original draft and leave retry to the student.
      await student.route("**/api/v1/comments/reply", route => route.abort("connectionreset"), { times: 1 });
      await card.getByRole("button", { name: studentText.send, exact: true }).tap();
      await expect(card.locator("[data-reply-recovery]")).toContainText(studentText.replyUnconfirmed);
      await expect(field).toHaveValue(answer);
      await expect(field).toBeFocused();
      await card.locator("[data-reply-recovery]").getByRole("button").tap();
      await expect(field).toHaveValue(answer);
      await field.press("Escape");
      await expect(card.locator('[data-reply-draft="reply"]')).toBeVisible();
      await student.locator('[data-student-dock="sheet"] [data-dock="write"]').click();
      const dismiss = student.getByRole("button", { name: "Spusti tipkovnicu", exact: true });
      await dismiss.tap();
      await student.locator('[data-student-dock=""] [data-dock="mentor"]').click();
      await card.getByRole("button", { name: studentText.reply, exact: true }).click();
      await expect(field).toHaveValue(answer);
    }
    if (mobile) {
      await student.setViewportSize({ width: 568, height: 320 });
      await expect(card.getByRole("textbox", { name: studentText.replyLabel })).toHaveValue(answer);
    }
    await card.getByRole("button", { name: studentText.send, exact: true }).click();
    await expect(card).toContainText(answer);

    await teacher.bringToFront();
    await expect(thread).toContainText(answer, { timeout: 10_000 });
    await expect(thread).toHaveAttribute("data-state", "answered");
    await expect(thread).toContainText(quote);
    const filters = teacher.getByRole("group", { name: teacherText.filterLabel, exact: true });
    await expect(filters.getByRole("button")).toHaveCount(3);
    await expect.poll(() => filters.evaluate(bar => {
      const rows = new Set(Array.from(bar.querySelectorAll("button"), button => button.offsetTop));
      return rows.size === 1 && bar.scrollWidth <= bar.clientWidth;
    })).toBe(true);
    const kind = thread.locator("header [data-tone]");
    await expect.poll(() => kind.evaluate(label =>
      label.clientHeight <= Math.ceil(parseFloat(getComputedStyle(label).lineHeight))
    )).toBe(true);
    if (layout !== "phone") {
      const open = thread.getByRole("button", { name: teacherText.reply, exact: true });
      const field = thread.getByRole("textbox", { name: teacherText.replyLabel, exact: true });
      await open.click();
      await field.fill(followUp);
      await field.press("Escape");
      await expect(thread.getByText(teacherText.unsent)).toBeVisible();
      await open.click();
      await expect(field).toHaveValue(followUp);
      if (mobile) {
        await teacher.setViewportSize({ width: 568, height: 320 });
        await expect(field).toHaveValue(followUp);
        await teacher.setViewportSize({ width: 390, height: 844 });
        await expect(field).toHaveValue(followUp);
      }
      await thread.getByRole("button", { name: teacherText.sendReply, exact: true }).click();
      await expect(teacher.getByText(teacherText.replySent, { exact: true })).toBeVisible();
      await expect(field).toBeHidden();
      await student.bringToFront();
      await expect(card).toContainText(followUp, { timeout: 15_000 });
    }
  } finally {
    await context.close();
  }
});
});
}

test.describe("A student's question on a phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("rotation preserves the selected passage and draft, and the teacher can answer the same thread", async ({
    page: student, browser, baseURL,
  }) => {
    test.setTimeout(60_000);
    const connect = institution("student");
    const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 }, ...BLOCK_SHELL_WORKER });
    await installJournalFixture(context);
    try {
      const teacher = await context.newPage();
      await connect(teacher, "teacher");
      await teacher.goto(`/aplikacija/nastavnik/rad/${DOKUMENT_T1}`);
      await expect(teacher.getByText(teacherText.empty)).toBeVisible();

      await student.bringToFront();
      await connect(student, "student");
      await student.goto(`/aplikacija/student/radni-prostor/${T1}`);
      await skipGuide(student);
      const editor = student.locator('.ProseMirror[contenteditable="true"]').first();
      await expect(editor).toContainText(quote);
      await editor.focus();
      await student.keyboard.press("Control+Home");
      await student.keyboard.press("Control+Shift+End");
      const dock = student.locator('[data-student-dock=""]');
      await dock.getByRole("button", { name: "Pitanje mentoru", exact: true }).tap();
      const form = student.getByRole("dialog", { name: studentText.newTitle });
      const field = form.getByRole("textbox", { name: studentText.newText });
      await expect(form).toContainText(quote);
      await field.fill(studentQuestion);
      await student.setViewportSize({ width: 568, height: 320 });
      await expect(field).toHaveValue(studentQuestion);
      await expect(form).toContainText(quote);
      await form.getByRole("button", { name: studentText.publish, exact: true }).tap();
      await expect(form).toBeHidden();
      const card = student.locator("[data-comments-root] [data-cid]").filter({ hasText: studentQuestion });
      await expect(card).toHaveCount(1);

      await teacher.bringToFront();
      const thread = teacher.locator('[data-thread-number="1"]');
      await expect(thread).toContainText(studentQuestion, { timeout: 20_000 });
      await expect(thread).toContainText(quote);
      await thread.getByRole("button", { name: teacherText.reply, exact: true }).click();
      await thread.getByRole("textbox", { name: teacherText.replyLabel, exact: true }).fill(mentorAnswer);
      await thread.getByRole("button", { name: teacherText.sendReply, exact: true }).click();

      await student.bringToFront();
      await student.setViewportSize({ width: 390, height: 844 });
      await expect(card).toContainText(mentorAnswer, { timeout: 20_000 });
      await expect(card).toContainText(quote);
      await expect(editor).toHaveText(quote);
    } finally {
      await context.close();
    }
  });
});
