import { createHash } from "node:crypto";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { clickBarTool } from "./fixtures/bar-tool";
import { startWithEditorPanel } from "./open-editor-panel";
import { skipGuide, skipLateGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const paragraph = (n: number, value: string) => ({
  type: "paragraph",
  id: id(n),
  children: [{ type: "text", text: value, marks: [] }],
});
const heading = (n: number, level: number, value: string) => ({ ...paragraph(n, value), type: "heading", level });
const chapterA = { id: id(3), title: "Prvi sintetički ogled" };
const chapterB = { id: id(5), title: "Drugi sintetički ogled" };
const documentFor = (deep: boolean) => canonicalizeJcs({
  schemaVersion: 4,
  nodes: [
    heading(1, 1, "Uvodna analiza"),
    paragraph(2, "Ovdje stoji poveznica: "),
    heading(3, 2, chapterA.title),
    paragraph(4, "A: Pokusni rezultat."),
    heading(5, 2, chapterB.title),
    paragraph(6, "B: Pokusni rezultat."),
    ...(deep ? [heading(7, 3, "Treća razina pokusa"), paragraph(8, "Zaključak pokusa.")] : []),
  ],
  sources: [],
});

async function openWork(page: Page, deep = false) {
  const jcs = documentFor(deep);
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"),
      document: Buffer.from(jcs).toString("base64"),
    } });
  });

  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

async function moveAndCheck(page: Page, touch: boolean) {
  const editor = await openWork(page);

  const toc = page.getByRole("navigation", { name: "Sadržaj na listu" });
  const aBefore = /^1\.1\.?\s+Prvi sintetički ogled/u;
  const bBefore = /^1\.2\.?\s+Drugi sintetički ogled/u;
  const aAfter = /^1\.2\.?\s+Prvi sintetički ogled/u;
  const bAfter = /^1\.1\.?\s+Drugi sintetički ogled/u;
  await expect(toc.getByRole("button", { name: aBefore })).toBeVisible();
  await expect(toc.getByRole("button", { name: bBefore })).toBeVisible();

  await editor.locator(`[data-node-id="${id(2)}"]`).click();
  await page.keyboard.press("End");
  await clickBarTool(page, "insert", /^Umetni\b/u);
  await page.getByRole("dialog", { name: "Umetni", exact: true })
    .getByRole("button", { name: /^Unakrsna uputnica/u }).click();
  const picker = page.getByRole("dialog", { name: "Unakrsna uputnica", exact: true });
  await picker.getByRole("button", { name: bBefore }).click();
  await expect(picker).toHaveCount(0);

  const marker = editor.locator("[data-cross-reference]");
  const target = editor.locator(`h2[data-node-id="${chapterB.id}"]`);
  await expect(marker).toHaveAttribute("data-target-id", chapterB.id);
  await expect(marker).toHaveText("poglavlje 1.2");

  if (touch) {
    await page.locator('[data-editor-chrome] button[data-shell-icon="rail"]').tap();
    const drawer = page.locator('dialog[data-drawer-side="left"]');
    await expect(drawer).toBeVisible();
    const chapter = drawer.getByRole("button", { name: /Radnje za poglavlje: .*Drugi sintetički ogled/u });
    await chapter.tap();
    const menu = drawer.locator("[data-chapter-sheet]");
    await expect(menu).toBeVisible();
    await expect(menu).toContainText(chapterB.title);
    // In the drawer the actions are part of the panel: no frame, and nothing past the drawer's edge.
    expect(await menu.evaluate((el) => {
      const frame = el.parentElement!;
      const edge = el.closest("dialog")!.getBoundingClientRect().right;
      const inside = [...el.querySelectorAll("button, p, textarea, select")].every((item) => item.getBoundingClientRect().right <= edge);
      return { border: getComputedStyle(frame).borderTopWidth, inside };
    })).toEqual({ border: "0px", inside: true });
    await expect(drawer.getByRole("button", { name: "Premjesti poglavlje gore" })).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(drawer.locator('details[data-rail-section="chapter"] > summary')).toBeFocused();
    await drawer.locator("[data-rail-back]").tap();
    await chapter.tap();
    await menu.getByRole("button", { name: "Premjesti poglavlje gore" }).tap();
    await drawer.getByRole("button", { name: "Zatvori panel", exact: true }).tap();
  } else {
    await target.click();
    await page.keyboard.press("Alt+Shift+ArrowUp");
  }
  await expect(toc.getByRole("button", { name: aAfter })).toBeVisible();
  await expect(toc.getByRole("button", { name: bAfter })).toBeVisible();
  await expect(marker).toHaveText("poglavlje 1.1");
  await expect(marker).toHaveAttribute("data-target-id", chapterB.id);

  await marker.click();
  await expect(picker).toContainText(chapterB.title);
  await picker.getByRole("button", { name: "Idi na cilj" }).click();
  await expect(picker).toHaveCount(0);
  await expect(editor).toBeFocused();
  await expect.poll(() => target.evaluate((node) => {
    const anchor = node.ownerDocument.getSelection()?.anchorNode;
    return !!anchor && node.contains(anchor);
  })).toBe(true);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(toc.getByRole("button", { name: aBefore })).toBeVisible();
  await expect(toc.getByRole("button", { name: bBefore })).toBeVisible();
  await expect(marker).toHaveText("poglavlje 1.2");
  await expect(marker).toHaveAttribute("data-target-id", chapterB.id);
}
for (const touch of [false, true]) {
  test.describe(touch ? "touch chapter actions" : "hardware shortcut", () => {
    test.use({ viewport: { width: 430, height: 900 }, hasTouch: touch, isMobile: touch });
    test("chapter move updates the sheet TOC and live reference without changing the target", ({ page }) => moveAndCheck(page, touch));
  });
}

test.describe("chapter depth on a phone", () => {
  test.use({ viewport: { width: 390, height: 900 }, hasTouch: true, isMobile: true });
  test("explains the limit without changing the heading", async ({ page }) => {
    const editor = await openWork(page, true);
    const before = await editor.textContent();
    await page.locator('[data-editor-chrome] button[data-shell-icon="rail"]').tap();
    const drawer = page.locator('dialog[data-drawer-side="left"]');
    // The outline starts folded. Reveal level three without navigating away from the drawer.
    await drawer.getByRole("button", { name: "Rasklopi sve", exact: true }).tap();
    await drawer.getByRole("button", { name: /Radnje za poglavlje: .*Treća razina pokusa/u }).tap();
    const menu = drawer.locator("[data-chapter-sheet]");
    const note = menu.getByRole("note").filter({ hasText: "Četvrta razina naslova nije dostupna." });
    await expect(note).toBeVisible();
    expect(await note.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    expect(await editor.textContent()).toBe(before);
  });
});

test("E09: resume the selected chapter and the same writing goal after reopening", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await startWithEditorPanel(page);
  const sheet = await openWork(page);
  await skipLateGuide(page);
  await sheet.press("Control+k");
  const tools = page.getByRole("dialog", { name: "Svi alati", exact: true });
  await tools.getByRole("combobox").fill("Sesija pisanja: započni");
  await tools.getByRole("combobox").press("Enter");
  const start = page.getByRole("dialog", { name: "Sesija pisanja" });
  await start.getByRole("button", { name: "150", exact: true }).click();
  await start.getByRole("button", { name: "25 min", exact: true }).click();
  await start.getByRole("button", { name: "Započni", exact: true }).click();
  const goal = page.locator("[data-foot-words]");
  await expect(goal).toHaveText("0 od 150 riječi");
  const tab = page.locator("[data-panel-scroll] [role=tablist]").getByRole("tab").filter({ hasText: /^Rad$/ });
  await tab.click();
  await sheet.getByText("A: Pokusni rezultat.").click();
  const saved = () => page.evaluate(() => Object.keys(localStorage)
    .filter(key => key.startsWith("ductura.writing-help.") && key.endsWith(".cards"))
    .map(key => JSON.parse(localStorage.getItem(key)!).lastChapterId));
  await expect.poll(saved).toContain(chapterA.id);
  await page.reload();
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  await expect(goal).toHaveText("0 od 150 riječi");
  await tab.click();
  const resume = page.locator('[data-entry="resume"]');
  await expect(resume).toContainText(chapterA.title);
  await resume.click();
  await expect.poll(() => page.evaluate(() => window.getSelection()?.anchorNode?.parentElement?.closest("h2")?.textContent))
    .toBe(chapterA.title);
});

test("PL-E09: the place and the goal come back with the contents closed, and an untouched visit keeps them", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await startWithEditorPanel(page);
  const sheet = await openWork(page);
  await skipLateGuide(page);
  await page.locator('[data-side-toggle="left"]').first().click();
  await expect(page.locator("[data-rail-scroll]")).toHaveCount(0);
  await sheet.press("Control+k");
  const tools = page.getByRole("dialog", { name: "Svi alati", exact: true });
  await tools.getByRole("combobox").fill("Sesija pisanja: započni");
  await tools.getByRole("combobox").press("Enter");
  const start = page.getByRole("dialog", { name: "Sesija pisanja" });
  await start.getByRole("button", { name: "150", exact: true }).click();
  await start.getByRole("button", { name: "Započni", exact: true }).click();
  await sheet.getByText("B: Pokusni rezultat.").click();
  const session = () => page.evaluate(() => Object.keys(localStorage)
    .filter(key => key.startsWith("ductura.writing-session:")).map(key => JSON.parse(localStorage.getItem(key)!).goalWords));
  const place = () => page.evaluate(() => Object.keys(localStorage)
    .filter(key => key.startsWith("ductura.writing-help.") && key.endsWith(".cards"))
    .map(key => JSON.parse(localStorage.getItem(key)!).lastChapterId));
  await expect.poll(place).toEqual([chapterB.id]);
  const resume = page.locator('[data-entry="resume"]');
  const tab = page.locator("[data-panel-scroll] [role=tablist]").getByRole("tab").filter({ hasText: /^Rad$/ });
  // The first visit only looks; the second moves on before the panel is opened. Both still offer the place left.
  for (const moves of [false, true]) {
    await page.reload();
    await expect(sheet).toBeVisible({ timeout: 20_000 });
    if (moves) {
      await sheet.getByText("A: Pokusni rezultat.").click();
      await expect.poll(place).toEqual([chapterA.id]);
    }
    await tab.click();
    await expect(resume).toContainText(chapterB.title);
    expect(await session()).toEqual([150]);
  }
  await resume.click();
  await expect.poll(() => page.evaluate(() => window.getSelection()?.anchorNode?.parentElement?.closest("h2")?.textContent))
    .toBe(chapterB.title);
});
