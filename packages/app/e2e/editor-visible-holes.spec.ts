import { axe } from "./a11y/check";
import { createHash } from "node:crypto";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { startWithEditorPanel } from "./open-editor-panel";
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
const jcs = canonicalizeJcs({
  schemaVersion: 4, sources: [],
  nodes: [
    heading(1, 1, "Ogledni rad"), paragraph(2, "Prije [?]."),
    heading(3, 2, "Vidljivo poglavlje"), paragraph(4, "Prva oznaka [?]."),
    heading(5, 3, "Vidljivi podnaslov"), paragraph(6, "Druga oznaka [izvor]."),
    heading(7, 2, "Sljedeće poglavlje"), paragraph(8, "Poslije [?]."),
  ],
});

async function openWork(page: Page) {
  const commits: string[] = [];
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/v1/evidence/commit")) {
      commits.push(path);
      return route.abort();
    }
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

  return { editor, commits };
}

test("IDE-S2: Provjera cycles only through the visible chapter until the whole work is shown", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 950 });
  await startWithEditorPanel(page);
  const { editor, commits } = await openWork(page);
  const rail = page.locator('aside[aria-label="Struktura rada"]');
  const row = page.locator('[data-provjera-row="praznine"]');
  await page.getByRole("tab", { name: /Pregled/ }).click();
  await expect(row).toContainText("4 mjesta čekaju dopunu");
  await rail.getByRole("button", { name: /^Radnje za poglavlje: .*Vidljivo poglavlje/u }).click();
  await page.getByRole("menuitem", { name: "Prikaži samo ovo poglavlje" }).click();
  await expect(row).toContainText("2 od 4 u radu");
  const after = editor.locator('[data-node-id="' + id(8) + '"]');
  await expect(after).toHaveAttribute("aria-hidden", "true");
  for (const [n, mark] of [[4, "[?]"], [6, "[izvor]"], [4, "[?]"]] as const) {
    await row.click();
    await expect(editor).toBeFocused();
    expect(await page.evaluate(() => {
      const selection = getSelection()!;
      return [selection.anchorNode?.parentElement?.closest("[data-node-id]")?.getAttribute("data-node-id"), selection.toString()];
    })).toEqual([id(n), mark]);
    await expect(after).toHaveAttribute("aria-hidden", "true");
  }
  await rail.getByRole("button", { name: "Prikaži cijeli rad" }).click();
  await expect(row).toContainText("4 mjesta čekaju dopunu");
  await expect(after).toBeVisible();
  expect(commits).toEqual([]);
});

test.describe("IDE-S2 on a phone", () => {
  test.use({ viewport: { width: 430, height: 900 }, hasTouch: true, isMobile: true });

  test("closing the structure drawer restores jumps outside the chapter", async ({ page }) => {
    const { editor, commits } = await openWork(page);
    const after = editor.locator('[data-node-id="' + id(8) + '"]');
    const dock = page.locator('[data-student-dock=""]');
    await dock.locator('[data-dock="contents"]').tap();
    const left = page.locator('dialog[data-drawer-side="left"]');
    await left.getByRole("button", { name: /^Radnje za poglavlje: .*Vidljivo poglavlje/u }).tap();
    const menu = left.locator("[data-chapter-sheet]");
    await menu.getByRole("menuitem", { name: "Prikaži samo ovo poglavlje" }).tap();
    await expect(menu).toBeHidden();
    await expect(after).toHaveAttribute("aria-hidden", "true");

    // Closing this drawer unmounts ChapterPanel and removes its visibility filter.
    await left.getByRole("button", { name: "Zatvori panel", exact: true }).tap();
    await expect(left).toHaveCount(0);
    await expect(after).not.toHaveAttribute("aria-hidden", "true");
    await expect(after).toBeVisible();

    await editor.locator('[data-node-id="' + id(7) + '"]').tap();
    const dismiss = dock.getByRole("button", { name: "Spusti tipkovnicu" });
    if (await dismiss.isVisible()) await dismiss.tap();
    await dock.locator('[data-dock="check"]').tap();
    const right = page.locator('dialog[data-drawer-side="right"]');
    const row = right.locator('[data-provjera-row="praznine"]');
    await expect(row).toContainText("4 mjesta čekaju dopunu");
    await row.tap();
    await expect(right).toHaveCount(0);
    await expect(editor).toBeFocused();
    expect(await after.evaluate((node) => {
      const selection = node.ownerDocument.getSelection();
      return selection && node.contains(selection.anchorNode) ? selection.toString() : null;
    })).toBe("[?]");
    expect(commits).toEqual([]);
  });
});

test("E03: the statistics add up across nested chapters and jump to the selected heading", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { editor, commits } = await openWork(page);
  await page.locator('footer[aria-label="Stanje rada"] [data-status-act="stats"]').click();
  const stats = page.getByRole("dialog", { name: "Statistika rada" });
  await expect(stats).toBeVisible();
  await expect(stats.getByText("7 riječi", { exact: true })).toBeVisible();
  await expect(stats.locator("button small")).toHaveText(["1 riječ", "2 riječi", "3 riječi", "1 riječ"]);
  await stats.getByRole("button", { name: /Vidljivi podnaslov/u }).click();
  await expect(stats).toBeHidden();
  await expect(editor).toBeFocused();
  await expect.poll(() => page.evaluate(() => getSelection()?.anchorNode?.parentElement?.closest("[data-node-id]")?.getAttribute("data-node-id"))).toBe(id(5));
  expect(commits).toEqual([]);
});

test.describe("E03 on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("the outline jumps to a nested heading without editing the work", async ({ page }, info) => {
    const { editor, commits } = await openWork(page);
    await page.locator('[data-student-dock] [data-dock="contents"]').tap();
    const left = page.locator('dialog[data-drawer-side="left"]');
    await left.locator("button.outline__link").filter({ hasText: "Sljedeće poglavlje" }).tap();
    await expect(left).toBeHidden();
    await expect(editor).toBeVisible();
    await expect.poll(() => page.evaluate(() => getSelection()?.anchorNode?.parentElement?.closest("[data-node-id]")?.getAttribute("data-node-id"))).toBe(id(7));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await axe(page, info, "editor-heading-390");
    expect(commits).toEqual([]);
  });
});
