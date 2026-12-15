// The same exchange as INT-04, with both workspaces already open in isolated
// browser contexts. Only the institution's responses are shared between them.
import { editorPanelLayoutsHr } from "../../../src/lib/i18n/messages.hr";
import { commentsHr as studentText } from "../src/host/editor/comments/messages.hr";
import { teacherCommentsMessages as teacherText } from "../src/host/teacher/comments/messages.hr";
import { ZIVI_ETAG, ZIVI_TEKST } from "../test-fakes/viz-nastavnik";
import { DOKUMENT_T1, REVIZIJA_T1 } from "../test-fakes/viz-predaja";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { skipGuide } from "./fixtures/guide";
import { BLOCK_SHELL_WORKER } from "./fixtures/shell-worker";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const paragraph = ZIVI_TEKST.nodes[0]!;
const quote = paragraph.children[0]!.text;
const threadId = "00000000-0000-4000-8000-0000000000a1";
const replyId = "00000000-0000-4000-8000-0000000000a2";
const question = "Možete li navesti primjer na kraju odlomka?";
const answer = "Dodat ću primjer gradskog vrta.";

const studentQuestion = "Trebam li ovdje dodati primjer?";
const mentorAnswer = "Da, navedite jedan primjer.";

function institution(author: "teacher" | "student" = "teacher") {
  const responder = author === "teacher" ? "student" : "teacher";
  const server = generatedServer("puno");
  let posted: { body: string; anchor: unknown; revision?: number } | undefined;
  let reply: { body: string } | undefined;

  return async (page: Page, role: "teacher" | "student") => {
    await page.clock.install({ time: new Date(FIKSNI_DATUM) });
    await page.route("**/api/v1/**", async (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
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
        return route.fulfill({ json: { comments } });
      }
      const result = server.answer(role, req.method(), path, req.postData());
      if (result === "hang") return;
      // The current institution also includes these optional profile fields.
      // The teacher access check reads this response through the strict API client.
      if (path === "/api/v1/me") {
        return route.fulfill({ json: { ...JSON.parse(result.body!), unit: null, mentorshipEligible: false } });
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

for (const mobile of [false, true]) {
test(`an anchored teacher comment and the student's reply reach both open workspaces without a reload (${mobile ? "phone" : "desktop"})`, async ({
  page: student, browser, baseURL,
}) => {
  test.setTimeout(60_000);
  const viewport = { width: 1440, height: 900 };
  const connect = institution();
  const context = await browser.newContext({ baseURL, viewport, ...BLOCK_SHELL_WORKER });
  try {
    await student.setViewportSize(mobile ? { width: 390, height: 844 } : viewport);
    await connect(student, "student");
    await student.goto(`/aplikacija/student/radni-prostor/${T1}`);
    await skipGuide(student);
    await expect(student.locator(".ProseMirror").first()).toContainText(quote);
    if (mobile) await student.locator('[data-student-dock=""] [data-dock="mentor"]').click();
    const commentsTab = student.getByRole("tab", { name: editorPanelLayoutsHr.groups.comments, exact: true });
    if (!mobile || await commentsTab.isVisible()) await commentsTab.click();
    if (!mobile) await expect(commentsTab).toHaveAttribute("aria-selected", "true");
    const panel = student.locator("[data-comments-root]");
    await expect(panel.getByText(studentText.empty, { exact: true })).toBeVisible();

    const teacher = await context.newPage();
    await connect(teacher, "teacher");
    await teacher.goto(`/aplikacija/nastavnik/rad/${DOKUMENT_T1}`);
    await expect(teacher.getByText(teacherText.empty)).toBeVisible();
    const passage = teacher.getByText(quote, { exact: true });
    await passage.selectText();
    await passage.dispatchEvent("mouseup");
    const form = teacher.getByRole("form", { name: teacherText.newTitle });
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
      await student.setViewportSize({ width: 568, height: 320 });
      await expect(card.getByRole("textbox", { name: studentText.replyLabel })).toHaveValue(answer);
    }
    await card.getByRole("button", { name: studentText.send, exact: true }).click();
    await expect(card).toContainText(answer);

    await teacher.bringToFront();
    await expect(thread).toContainText(answer, { timeout: 10_000 });
    await expect(thread).toHaveAttribute("data-state", "answered");
    await expect(thread).toContainText(quote);
  } finally {
    await context.close();
  }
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
      await thread.getByRole("button", { name: teacherText.reply, exact: true }).click();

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
