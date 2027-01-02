import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { BLOCKING, setTheme, settle, WCAG_TAGS } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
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

// ED-POB-95, ED-POB-44, TEH-9, TEH-8: the small field beside a formula. Pictures for docs/snimke/formula-polje
// are taken with SNIMKE=1.
const shots = process.env.SNIMKE === "1" ? "../../docs/snimke/formula-polje" : null;

for (const width of [1440, 390] as const) {
  for (const theme of ["light", "dark"] as const) {
    test.describe(`${width} ${theme}`, () => {
      test.use({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });

      test("a click opens a field beside the formula, which explains a mistake and changes the formula", async ({ page }) => {
        const editor = await openWork(page);
        await setTheme(page, theme);
        const name = `${width}-${theme === "dark" ? "tamna" : "svijetla"}.png`;
        const shot = async (state: string) => {
          if (!shots) return;
          mkdirSync(shots, { recursive: true });
          await settle(page);
          await page.screenshot({ path: `${shots}/${state}-${name}` });
        };
        const formula = editor.locator("[data-formula]").first();
        await formula.scrollIntoViewIfNeeded();
        await formula.click();
        const field = page.locator("[data-formula-field]");
        await expect(field).toBeVisible();
        const input = field.getByRole("textbox");
        const box = (await field.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);

        await input.press("Escape");
        await expect(field).toHaveCount(0);
        await shot("prije");

        // Two clicks on one place within half a second are a double click, which opens the window instead.
        await page.waitForTimeout(600);
        await formula.click();
        await input.fill("\\frac{a+b}{2");
        await expect(field).toContainText("Nedostaje zatvorena vitičasta zagrada }.");
        await shot("poslije-pogreska");
        // The drawing of a mistake reads on the field's ground (WCAG contrast of at least 4.5 : 1).
        const contrast = await field.locator(".katex-error").evaluate((error) => {
          const light = (colour: string) => (colour.match(/[\d.]+/gu)!.slice(0, 3).map(Number)
            .map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)))
            .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0.05);
          const ground = getComputedStyle(error.closest("[data-formula-field]")!).backgroundColor;
          const [a, b] = [light(getComputedStyle(error).color), light(ground)];
          return Math.max(a, b) / Math.min(a, b);
        });
        expect(contrast).toBeGreaterThanOrEqual(4.5);
        await input.fill("\\frac{a+b}{2}");
        await expect(field.locator("math")).toBeVisible();
        await shot("poslije-polje");
        await settle(page);
        const { violations } = await new AxeBuilder({ page }).include("[data-formula-field]").withTags(WCAG_TAGS).analyze();
        expect(violations.filter(({ impact }) => BLOCKING.includes(impact!)).map(({ id }) => id)).toEqual([]);
        await input.press("Enter");
        await expect(field).toHaveCount(0);
        await expect(formula).toHaveAttribute("data-tex", "\\frac{a+b}{2}");
      });
    });
  }
}

test("copying the formula draft as LaTeX and MathML leaves the work unchanged", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const editor = await openWork(page);
  const formula = editor.locator("[data-formula]").first();
  const saved = await formula.getAttribute("data-tex");
  expect(saved).toBeTruthy();
  const commits: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/v1/evidence/commit")) commits.push(path);
  });

  await formula.click();
  const field = page.locator("[data-formula-field]");
  const input = field.getByRole("textbox");
  const draft = "\\frac{a+b}{2}";
  await expect(input).toHaveValue(saved!);
  expect(saved).not.toBe(draft);
  await input.fill(draft);
  await field.getByRole("button", { name: "LaTeX u međuspremnik", exact: true }).click();
  await expect(field.getByRole("status")).toHaveText("Kopirano u međuspremnik.");
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(draft);
  await expect(formula).toHaveAttribute("data-tex", saved!);

  await field.getByRole("button", { name: "MathML u međuspremnik", exact: true }).click();
  await expect.poll(() => page.evaluate(async () => {
    const xml = new DOMParser().parseFromString(await navigator.clipboard.readText(), "application/xml");
    const math = xml.documentElement;
    const fraction = math.querySelector("mfrac");
    return {
      root: math.localName, namespace: math.namespaceURI,
      parts: fraction ? Array.from(fraction.children, (node) => node.textContent) : [],
      source: math.querySelector('annotation[encoding="application/x-tex"]')?.textContent,
    };
  })).toEqual({ root: "math", namespace: "http://www.w3.org/1998/Math/MathML", parts: ["a+b", "2"], source: draft });

  await expect(input).toHaveValue(draft);
  await input.press("Escape");
  await expect(field).toHaveCount(0);
  await expect(formula).toHaveAttribute("data-tex", saved!);
  expect(commits).toEqual([]);
});

// The window shows "Učitavanje…" until the full one has arrived. The swap must not leave a moment without
// an open dialog: an Escape pressed then reaches nothing and the window stays.
test("the full formula window is open as soon as it takes the place of the loading one", async ({ page }) => {
  const editor = await openWork(page);
  await editor.locator("[data-formula]").first().click();
  await page.evaluate(() => {
    const seen = { dialogs: new Set<Node>(), closed: 0 };
    Object.assign(window, { seen });
    new MutationObserver(() => {
      for (const dialog of document.querySelectorAll<HTMLDialogElement>('dialog[data-window="dialog"]')) {
        seen.dialogs.add(dialog);
        if (!dialog.open) seen.closed += 1;
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.locator("[data-formula-field]").getByRole("button", { name: "Otvori u prozoru" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("tablist").first()).toBeVisible();
  expect(await page.evaluate(() => {
    const { seen } = window as unknown as { seen: { dialogs: Set<Node>; closed: number } };
    return { dialogs: seen.dialogs.size, closed: seen.closed };
  })).toEqual({ dialogs: 2, closed: 0 });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

// ED-POB-44: the formula as a picture, drawn on a canvas because the page may load no picture to draw from.
for (const [width, theme] of [[1440, "light"], [390, "dark"]] as const) {
  test.describe(`picture ${width} ${theme}`, () => {
    test.use({ viewport: { width, height: 900 }, deviceScaleFactor: 2, permissions: ["clipboard-read", "clipboard-write"] });

    test("the field copies the formula as a picture with ink in it", async ({ page }) => {
      const editor = await openWork(page);
      await setTheme(page, theme);
      const formula = editor.locator("[data-formula]").first();
      await formula.scrollIntoViewIfNeeded();
      await formula.click();
      const field = page.locator("[data-formula-field]");
      await field.getByRole("textbox").fill("x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}");
      await field.getByRole("button", { name: "Slika u međuspremnik" }).click();
      await expect(field.getByRole("status")).toHaveText("Kopirano u međuspremnik.");
      // White paper with some black on it: neither empty nor filled.
      const ink = await page.evaluate(async () => {
        const [item] = await navigator.clipboard.read();
        const picture = await createImageBitmap(await item!.getType("image/png"));
        const canvas = new OffscreenCanvas(picture.width, picture.height);
        const context = canvas.getContext("2d")!;
        context.drawImage(picture, 0, 0);
        const { data } = context.getImageData(0, 0, picture.width, picture.height);
        let dark = 0;
        for (let i = 0; i < data.length; i += 4) if (data[i]! < 128) dark += 1;
        return dark / (picture.width * picture.height);
      });
      expect(ink).toBeGreaterThan(0.01);
      expect(ink).toBeLessThan(0.4);
      if (process.env.SNIMKE === "1") {
        mkdirSync("../../docs/snimke/ED-POB-44", { recursive: true });
        await settle(page);
        await page.screenshot({ path: `../../docs/snimke/ED-POB-44/slika-${width}-${theme}.png` });
      }
    });
  });
}
