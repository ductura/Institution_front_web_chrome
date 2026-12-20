import { expect, test, type Page } from "./fixtures/test";
import { openDraft } from "./fixtures/editor-draft";
import { DOKUMENT_T1 } from "../test-fakes/viz-predaja";
import { teacherCommentsMessages as comments } from "../src/host/teacher/comments/messages.hr";
const portrait = { width: 390, height: 844 };
const narrow = { width: 320, height: 568 };
const landscape = { width: 568, height: 320 };
test.use({ hasTouch: true, isMobile: true, viewport: portrait });

// The native keyboard changes the visual viewport without resizing the layout.
async function keyboardHeight(page: Page, visible: number | null) {
  await page.evaluate(height => {
    const view = window.visualViewport!;
    if (height === null) Reflect.deleteProperty(view, "height");
    else Object.defineProperty(view, "height", { configurable: true, value: height });
    view.dispatchEvent(new Event("resize"));
  }, visible);
}

for (const role of ["student", "teacher"] as const) {
  test(`${role}: both draft sheets keep the active dock and a usable close path on rotation`, async ({ page }) => {
    const { url, writes } = await openDraft(page, role);
    const dock = page.locator('[data-student-dock=""]');
    const focus = page.locator('[data-above-sheet] button[data-tool="focus"]:visible');
    await focus.tap();
    await expect(page.locator('[data-focus="true"]')).toBeVisible();
    await expect(dock).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(page.locator('[data-focus="true"]')).toHaveCount(0);
    await expect(dock).toBeVisible();
    await dock.locator('[data-dock="contents"]').tap();
    const structure = page.locator('dialog[data-drawer-side="left"]');
    await expect(structure).toHaveAccessibleName("Struktura rada");
    const sheetDock = (side: "left" | "right") => page.locator(`dialog[data-drawer-side="${side}"] [data-student-dock="sheet"]`);
    await expect(sheetDock("left").locator('[data-dock="contents"]')).toHaveAttribute("aria-current", "true");
    await expect(sheetDock("left")).toBeInViewport({ ratio: 0.99 });
    await sheetDock("left").locator('[data-dock="sources"]').tap();
    await expect(structure).toBeHidden();
    const tools = sheetDock("right");
    for (const section of ["sources", "check", "mentor"]) {
      const current = tools.locator(`[data-dock="${section}"]`);
      if (section !== "sources") await current.tap();
      await expect(current).toHaveAttribute("aria-current", "true");
      await expect(tools.locator('[aria-current="true"]')).toHaveCount(1);
    }
    const drawer = page.locator('dialog[data-drawer-side="right"][open]');
    const heightRatio = () => drawer.evaluate(node => node.getBoundingClientRect().height / window.innerHeight);
    // Both roles need the full short viewport for tabs, comments and navigation.
    for (const viewport of [landscape, narrow]) {
      await page.setViewportSize(viewport);
      if (viewport === landscape) {
        await expect.poll(heightRatio).toBeGreaterThan(0.95);
      } else if (role === "teacher") {
        await expect.poll(heightRatio).toBeCloseTo(0.64, 2);
      } else {
        await expect.poll(heightRatio).toBeLessThan(0.8);
      }
      await expect(tools).toBeInViewport({ ratio: 0.99 });
      await expect(tools.locator('[data-dock="mentor"]')).toHaveAttribute("aria-current", "true");
      await expect(tools.locator("[data-dock]")).toHaveCount(5);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    }
    if (role === "student") {
      await expect(page.locator("[data-mentor-tab]:visible")).toBeVisible();
      await tools.locator('[data-dock="write"]').tap();
      await expect(page.locator(".ProseMirror")).toBeFocused();
    } else {
      await expect(page.getByRole("tab", { name: "Komentari", exact: true })).toHaveAttribute("aria-selected", "true");
      await page.keyboard.press("Escape");
      await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
    }
    await expect(tools).toBeHidden();
    await expect(page).toHaveURL(url);
    // The student client mirrors the open draft for its live reader. No commit,
    // submission, comment or revision request is triggered by navigating panels.
    const unexpected = writes.filter(path => role !== "student" || path !== `/api/v1/live/${DOKUMENT_T1}`);
    expect(unexpected).toEqual([]);
  });
}

test("student: typing, rotating with the keyboard open and returning from Mentor preserve the draft", async ({ page }) => {
  await openDraft(page, "student");
  const editor = page.locator('.ProseMirror[contenteditable="true"]');
  const dock = page.locator('[data-student-dock=""]');
  await dock.locator('[data-dock="write"]').tap();
  await expect(editor).toBeFocused();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Dopuna");
  await keyboardHeight(page, 438);
  await expect(page.locator('[data-writing-viewport="normal"]')).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await keyboardHeight(page, 182);
  await expect(page.locator('[data-writing-viewport="short"]')).toBeVisible();
  await expect(editor).toBeFocused();
  await page.keyboard.insertText(" nakon rotacije");
  await expect(editor).toContainText("Dopuna nakon rotacije");
  const dismiss = page.getByRole("button", { name: "Spusti tipkovnicu" });
  await expect.poll(() => dismiss.evaluate(button => {
    const box = button.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= visualViewport!.height + 1 &&
      button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
  })).toBe(true);
  await dismiss.tap();
  await expect(editor).not.toBeFocused();
  await keyboardHeight(page, null);
  await page.setViewportSize(narrow);
  await expect(page.locator("[data-writing-viewport]")).toHaveCount(0);
  await dock.locator('[data-dock="mentor"]').tap();
  await page.locator('[data-student-dock="sheet"] [data-dock="write"]').tap();
  await expect(editor).toBeFocused();
  await expect(editor).toContainText("Dopuna nakon rotacije");
});

test("teacher: a comment draft survives rotation and reopening without editing the manuscript", async ({ page }) => {
  const { url, writes } = await openDraft(page, "teacher");
  const paper = page.locator("[data-work-scroll] > [data-sheet-theme]");
  await expect(paper).toContainText("Lokalni mediji i izborna kampanja");
  const original = await paper.innerText();
  await page.locator('[data-student-dock=""] [data-dock="comment"]').tap();
  const dialog = page.getByRole("dialog", { name: comments.newTitle, exact: true });
  const input = dialog.getByRole("textbox", { name: comments.wholeLabel, exact: true });
  await expect(input).toBeFocused();
  const note = "Pojasni zaključak u drugom odlomku.";
  await page.keyboard.insertText(note);
  await page.setViewportSize(landscape);
  await expect(input).toHaveValue(note);
  await page.setViewportSize(narrow);
  await dialog.getByRole("button", { name: comments.keepDraft }).tap();
  await expect(dialog).toBeHidden();
  await page.locator('[data-student-dock="sheet"] [data-dock="comment"]').tap();
  await expect(input).toHaveValue(note);
  await expect(input).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[data-drawer-side]")).toBeHidden();
  await page.setViewportSize(portrait);
  await expect(paper).toHaveText(original, { useInnerText: true });
  await expect(paper.locator('[contenteditable="true"]')).toHaveCount(0);
  await expect(page).toHaveURL(url);
  expect(writes).toEqual([]);
});
