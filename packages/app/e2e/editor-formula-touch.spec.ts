import { createHash } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { BLOCKING, setTheme, settle, WCAG_TAGS } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import type { Locator } from "@playwright/test";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "heading") node.level = 2;
  if (node.type === "image") {
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
}
const jcs = canonicalizeJcs(manuscript);

async function openWork(page: Page) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    if (path.endsWith("/profile-tools")) return route.fulfill({ json: { tools: ["formula"] } });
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

/** Share of the element's pixels that stand out from its background: 0 when a drawing has the background's colour, is clipped or is hidden. */
async function ink(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const png = (await target.screenshot({ animations: "disabled" })).toString("base64");
  return page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: "image/png" }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
    canvas.drawImage(bitmap, 0, 0);
    const { data: px } = canvas.getImageData(0, 0, bitmap.width, bitmap.height);
    const light = (i: number) => px[i]! * 0.299 + px[i + 1]! * 0.587 + px[i + 2]! * 0.114;
    // The most common lightness is the background.
    const counts = new Array<number>(256).fill(0);
    for (let i = 0; i < px.length; i += 4) counts[Math.round(light(i))]!++;
    const ground = counts.indexOf(Math.max(...counts));
    let seen = 0;
    for (let i = 0; i < px.length; i += 4) if (Math.abs(light(i) - ground) > 90) seen++;
    return seen / (px.length / 4);
  }, png);
}

/** What axe holds against the open window: its blocking findings, with the elements they are on. */
async function barriers(page: Page) {
  await settle(page);
  const { violations } = await new AxeBuilder({ page }).include("dialog[open]").withTags(WCAG_TAGS).analyze();
  return violations.filter(({ impact }) => BLOCKING.includes(impact!)).map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

test.use({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });

for (const [label, digits, tex] of [
  ["razlomak", "12", "\\frac{1}{2}"],
  ["matrica 2×2", "1234", "\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}"],
] as const) {
  test(`360 px: complete ${label} by touch without Tab`, async ({ page }) => {
    const editor = await openWork(page);
    await editor.locator("p").first().tap();
    const dock = page.locator('[data-student-dock=""]');
    await dock.getByRole("button", { name: "Umetni", exact: true }).tap();
    // The sample's Umetni opens as a dialog of buttons; the block formula, not "Formula unutar retka".
    await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: "Formula", exact: true }).tap();
    const dialog = page.getByRole("dialog", { name: "Formula", exact: true });
    const field = dialog.getByRole("textbox", { name: /^Zapis/u, includeHidden: true });
    const next = dialog.getByRole("button", { name: "Sljedeće polje" });
    const save = dialog.getByRole("button", { name: "Potvrdi" });
    if (label.startsWith("matrica")) await dialog.getByRole("tab", { name: "Matrice i sustavi", exact: true }).tap();
    await dialog.getByRole("button", { name: label, exact: true }).tap();
    for (const [index, digit] of Array.from(digits).entries()) {
      await expect(save).toBeDisabled();
      if (index > 0) {
        expect((await next.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await next.tap();
      }
      const place = dialog.locator("[data-place]").nth(index);
      await expect(place).toBeFocused();
      await expect(place).toHaveValue("");
      await page.keyboard.insertText(digit);
    }
    await expect(next).toHaveCount(0);
    await expect(field).toHaveValue(tex);
    await expect(save).toBeEnabled();
    if (digits.length === 4) {
      // KaTeX writes every formula twice; only the MathML copy may show, in the preview and in the tiles.
      const copies = dialog.locator(".katex-html");
      expect(await copies.count()).toBeGreaterThan(0);
      for (const copy of await copies.all()) await expect(copy).toBeHidden();
      const cells = dialog.getByRole("group", { name: "Pregled formule", exact: true }).locator("math mtd");
      await expect(cells).toHaveCount(4);
      const positions = await cells.evaluateAll(items => items.map(el => {
        const { top, bottom, left, right, width, height } = el.getBoundingClientRect();
        return { top, bottom, left, right, width, height };
      }));
      for (const box of positions) {
        expect(box.width).toBeGreaterThan(0);
        expect(box.height).toBeGreaterThan(0);
      }
      expect(positions[0]!.right).toBeLessThanOrEqual(positions[1]!.left);
      expect(positions[0]!.bottom).toBeLessThanOrEqual(positions[2]!.top);
    }
    await save.tap();
    await expect(dialog).toHaveCount(0);
    await expect.poll(() => editor.locator("[data-formula]").evaluateAll(nodes =>
      nodes.map(node => node.getAttribute("data-tex")))).toContain(tex);
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  // Keep the same route through the tabs, but give each drawing grid and the populated preview their own axe run.
  const tabs = ["Osnovno", "Matrice i sustavi", "Gotove"] as const;
  const openTab = async (page: Page, target: typeof tabs[number]) => {
    const { dialog } = await newFormula(page, colorScheme);
    for (const tab of tabs) {
      await dialog.getByRole("tab", { name: tab, exact: true }).tap();
      if (tab === target) break;
    }
    return dialog;
  };
  for (const tab of tabs) {
    test(`every drawing in the formula window can be seen: ${tab} (${colorScheme})`, async ({ page }) => {
      const dialog = await openTab(page, tab);
      const tiles = dialog.getByRole("tabpanel").locator("button:has(math)");
      expect(await tiles.count()).toBeGreaterThan(0);
      for (const tile of await tiles.all()) {
        const math = tile.locator("math");
        expect((await math.boundingBox())!.height).toBeGreaterThan(8);
        expect(await ink(page, math), await tile.innerText()).toBeGreaterThan(0.01);
      }
      expect(await barriers(page), tab).toEqual([]);
    });
  }
  test(`the formula preview can be seen (${colorScheme})`, async ({ page }) => {
    const dialog = await openTab(page, "Gotove");
    await dialog.getByRole("button", { name: "Standardna devijacija", exact: true }).tap();
    expect(await ink(page, dialog.locator("math").first())).toBeGreaterThan(0.01);
    expect(await barriers(page), "a formula in the preview").toEqual([]);
  });
}

for (const [label, size] of [["phone", { width: 360, height: 640 }], ["low phone", { width: 640, height: 360 }], ["short desktop", { width: 1250, height: 700 }]] as const) {
  test(`the drawing never covers what has the focus (${label})`, async ({ page }) => {
    const editor = await openWork(page);
    await editor.locator("p").first().tap();
    await page.locator('[data-student-dock=""]').getByRole("button", { name: "Umetni", exact: true }).tap();
    await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: "Formula", exact: true }).tap();
    const dialog = page.getByRole("dialog", { name: "Formula", exact: true });
    await dialog.getByRole("tab", { name: "Matrice i sustavi", exact: true }).tap();
    await dialog.getByRole("button", { name: "matrica 2×2", exact: true }).tap();
    await page.setViewportSize(size);
    const seen = new Set<string>();
    // Backwards the page moves up, which is when a control can come to rest under the drawing.
    for (const key of [...Array<string>(30).fill("Tab"), ...Array<string>(60).fill("Shift+Tab")]) {
      await page.keyboard.press(key);
      const { name, covered } = await dialog.evaluate((root) => {
        const el = document.activeElement!;
        const stage = root.querySelector('[role="group"][aria-label="Pregled formule"]')!.parentElement!;
        const a = el.getBoundingClientRect();
        const b = stage.getBoundingClientRect();
        const inBody = stage.parentElement!.contains(el) && !stage.contains(el);
        return { name: el.getAttribute("aria-label") ?? el.getAttribute("data-place") ?? el.textContent ?? "", covered: inBody && a.top < b.bottom - 1 && a.bottom > b.top + 1 };
      });
      seen.add(name);
      expect(covered, `${key}: ${name}`).toBe(false);
    }
    expect(seen.size).toBeGreaterThan(8);
  });
}

async function newFormula(page: Page, colorScheme?: "light" | "dark") {
  const editor = await openWork(page);
  if (colorScheme) await setTheme(page, colorScheme);
  await editor.locator("p").first().tap();
  await page.locator('[data-student-dock=""]').getByRole("button", { name: "Umetni", exact: true }).tap();
  await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: "Formula", exact: true }).tap();
  return { editor, dialog: page.getByRole("dialog", { name: "Formula", exact: true }) };
}

test("360 px: touching letters and an operator inserts the displayed formula", async ({ page }) => {
  const { editor, dialog } = await newFormula(page);
  await dialog.getByRole("tab", { name: "Slova i znakovi", exact: true }).tap();
  for (const name of ["alfa", "manje ili jednako", "beta"]) {
    await dialog.getByRole("button", { name, exact: true }).tap();
  }
  const field = dialog.getByRole("textbox", { name: /^Zapis/u });
  await expect(field).toHaveValue("\\alpha \\leq \\beta ");
  const preview = dialog.getByRole("group", { name: "Pregled formule", exact: true });
  await expect(preview.locator("math mi, math mo")).toHaveText(["α", "≤", "β"]);
  await dialog.getByRole("button", { name: "Potvrdi", exact: true }).tap();
  await expect(dialog).toHaveCount(0);
  await expect(editor.locator("[data-formula]").first()).toHaveAttribute("data-tex", "\\alpha \\leq \\beta");
});

test("360 px: a wide matrix scrolls inside its numbered block and leaves the sheet in place", async ({ page }) => {
  const editor = await openWork(page);
  const formula = editor.locator("[data-formula]").first();
  await settle(page);
  const size = await editor.evaluate((el) => ({ width: el.clientWidth, scroll: el.scrollWidth }));
  await formula.tap();
  await page.locator("[data-formula-field]").getByRole("button", { name: "Otvori u prozoru" }).tap();
  const dialog = page.getByRole("dialog", { name: "Formula", exact: true });
  const field = dialog.getByRole("textbox", { name: /^Zapis/u });
  await expect(dialog).toBeVisible();
  if (!(await field.isVisible())) await dialog.locator("summary").tap();
  const row = Array.from({ length: 8 }, (_, i) => String(12345670 + i)).join(" & ");
  const tex = "\\begin{pmatrix}" + row + " \\\\ " + row + "\\end{pmatrix}";
  await field.fill(tex);
  const preview = dialog.getByRole("group", { name: "Pregled formule", exact: true });
  await expect(preview.locator("math mtd")).toHaveCount(16);
  await expect.poll(() => preview.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await dialog.getByRole("button", { name: "Potvrdi", exact: true }).tap();
  await expect(dialog).toHaveCount(0);
  await expect(formula).toHaveAttribute("data-tex", tex);
  await expect(formula).toHaveAttribute("data-number", /.+/u);
  await settle(page);
  const display = formula.locator(".katex-display");
  await expect(display).toHaveCSS("overflow-x", "auto");
  const layout = await display.evaluate((scroll) => {
    const block = scroll.parentElement!;
    const sheet = block.closest(".ProseMirror")!;
    const drawing = scroll.querySelector(".katex")!;
    const outer = block.getBoundingClientRect();
    const area = scroll.getBoundingClientRect();
    const before = block.previousElementSibling!.getBoundingClientRect();
    const after = block.nextElementSibling!.getBoundingClientRect();
    const start = drawing.getBoundingClientRect();
    scroll.scrollLeft = scroll.scrollWidth;
    const end = drawing.getBoundingClientRect();
    return {
      size: { width: sheet.clientWidth, scroll: sheet.scrollWidth },
      local: scroll.scrollLeft > 0 && end.left < start.left,
      edges: Math.abs(start.left - area.left) <= 1 && Math.abs(end.right - area.right) <= 1,
      fullHeight: scroll.scrollHeight <= scroll.clientHeight + 1 && start.top >= area.top && start.bottom <= area.bottom,
      numbered: getComputedStyle(block, "::after").content !== "none" && area.right < outer.right,
      separate: before.bottom <= area.top + 1 && after.top >= area.bottom - 1,
    };
  });
  expect(layout).toEqual({ size, local: true, edges: true, fullHeight: true, numbered: true, separate: true });
});

// TEH-11: the symbol keyboard of a phone. A long formula scrolling in its frame is covered above.
test.describe("400 px", () => {
  test.use({ viewport: { width: 400, height: 844 } });
  test("every symbol of every tab is reached by touch", async ({ page }) => {
    const { dialog } = await newFormula(page);
    const tabs = dialog.getByRole("tab");
    await expect(tabs.first()).toBeVisible();
    const count = await tabs.count();
    expect(count).toBeGreaterThan(1);
    for (let i = 0; i < count; i++) {
      await tabs.nth(i).tap();
      const keys = dialog.getByRole("tabpanel").getByRole("button");
      await expect(keys.first()).toBeVisible();
      for (const key of await keys.all()) {
        if (!(await key.isVisible())) continue;
        await key.scrollIntoViewIfNeeded();
        const box = (await key.boundingBox())!;
        const name = `${await tabs.nth(i).innerText()}: ${await key.getAttribute("aria-label") ?? await key.innerText()}`;
        expect(Math.min(box.width, box.height), name).toBeGreaterThanOrEqual(43.5);
        expect(box.x >= 0 && box.x + box.width <= 400, name).toBe(true);
      }
    }
  });
});
