import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";

import { axe } from "../../../../e2e/support/axe.js";
import { copiedFrontAliases } from "../../vitest.alias.ts";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const fixture = fileURLToPath(new URL("EditorPanelLayout.fixture.tsx", import.meta.url)).replaceAll("\\", "/");
const localDocument = fileURLToPath(new URL("../LocalDocument.tsx", import.meta.url)).replaceAll("\\", "/");
const requireCatalogue = createRequire(new URL("../../../../catalog/package.json", import.meta.url));
const { createServer } = requireCatalogue("vite");
const shell = '<!doctype html><html lang="hr"><meta charset="utf-8"><title>Ductura</title><div id="root"></div>'
  + '<script type="module" src="/src/components/editor/layout-prefs/EditorPanelLayout.fixture.tsx"></script>';
const app = await createServer({
  root, configFile: false, oxc: { jsx: { runtime: "automatic" } },
  server: { host: "127.0.0.1", port: 0, watch: null },
  resolve: { alias: copiedFrontAliases, dedupe: ["react", "react-dom"] },
  plugins: [{
    name: "editor-panel-fixture",
    enforce: "pre",
    // Any import that resolves to LocalDocument (relative, alias or with extension) gets the fixture.
    async resolveId(id, importer) {
      if (!id.includes("LocalDocument") || importer?.split("?")[0].replaceAll("\\", "/") === fixture) return null;
      const resolved = await this.resolve(id, importer, { skipSelf: true });
      return resolved && resolved.id.split("?")[0].replaceAll("\\", "/") === localDocument ? fixture : null;
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url !== "/") return next();
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(await server.transformIndexHtml("/", shell));
      });
    },
  }],
});

await app.listen();
let browser;
try {
  browser = await chromium.launch({ channel: process.env.DUCTURA_CHROMIUM_CHANNEL });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(app.resolvedUrls.local[0]);
  const toggleRail = page.getByRole("button", { name: "Struktura rada", exact: true });
  // ED-PRIKAZ: "Prilagodi panel" is an item of the rail's "Prikaz" menu.
  const customizeLeft = page.getByRole("menuitem", { name: "Prilagodi panel", exact: true });
  const openView = async () => { const view = page.locator("details[data-rail-view]"); if (!(await view.evaluate((d) => d.open))) await view.locator("> summary").click(); };
  const customizeRight = page.getByRole("button", { name: "Prilagodi desni panel" });
  const dialog = page.getByRole("dialog");
  const choose = async (open, choice) => {
    if (open === customizeLeft) await openView();
    await open.click();
    await dialog.getByLabel("Raspored", { exact: true }).selectOption({ label: choice });
    await dialog.getByRole("button", { name: "Gotovo" }).click();
  };

  await expect(page.getByRole("complementary", { name: "Struktura rada" })).toBeVisible();
  await toggleRail.click();
  await expect(page.getByRole("complementary", { name: "Struktura rada" })).toHaveCount(0);
  await toggleRail.click();
  await choose(customizeLeft, "Kartice");
  await page.getByRole("tab", { name: "Napredak" }).click();
  await expect(page.getByRole("tabpanel", { name: "Napredak" })).toBeVisible();
  await choose(customizeRight, "Uz tekst");
  await expect(page.getByRole("heading", { name: "Komentari ovdje" })).toBeVisible();
  await page.getByRole("tab", { name: "Struktura", exact: true }).click();
  await page.getByRole("button", { name: /^[\d.]+ Teorijski okvir/ }).click();
  await expect(page.getByRole("complementary", { name: "Bočni panel" }).getByText(/Teorijski okvir/)).toBeVisible();
  await choose(customizeRight, "Ikone uz rub");
  await page.getByRole("button", { name: "Izvori", exact: true }).click();
  await expect(page.getByRole("complementary", { name: "Bočni panel" })).toHaveCSS("width", "66px");
  await page.reload();
  await expect(page.getByRole("tab", { name: "Napredak" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Izvori", exact: true })).toBeVisible();
  await axe(page);

  // ED-STUD-LIST-VELICINA: the drawers start at 1090 (rail) and 1160 (panel), so those edges are checked too.
  for (const width of [1250, 1160, 1090, 1050, 760, 640]) {
    await page.setViewportSize({ width, height: 900 });
    await toggleRail.click();
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveCSS("width", "320px");
    if (width === 640) {
      // A jump closes the drawer on purpose (EditorPanelLayout passes onJump={close}); the outline is there on reopening.
      await dialog.getByRole("button", { name: /^[\d.]+ Teorijski okvir/ }).click();
      await expect(dialog).toHaveCount(0);
      await toggleRail.click();
      await expect(dialog).toBeVisible();
      // The drawer shows the chapter cards ("Dvije razine"): the jump moved the cursor, so the chapter's card is the current place.
      await expect(dialog.getByRole("button", { name: /^[\d.]+ Teorijski okvir/ })).toHaveAttribute("aria-current", "location");
    }
    await axe(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(toggleRail).toBeFocused();
  }

  await page.getByRole("button", { name: "Bočni panel", exact: true }).click();
  await expect(dialog).toHaveCSS("height", "684px");
  await customizeRight.click();
  const settings = page.getByRole("dialog", { name: "Prilagodi desni panel" });
  await settings.getByLabel("Na mobitelu", { exact: true }).selectOption({ label: "Kartice" });
  await axe(page);
  await page.keyboard.press("Escape");
  await expect(settings).toHaveCount(0);
  const panel = page.getByRole("dialog", { name: "Bočni panel" });
  await expect(panel).toHaveCSS("width", "380px");
  await page.mouse.click(10, 400);
  await expect(panel).toHaveCount(0);

  await page.keyboard.press("Control+Period");
  await expect(page.getByRole("button", { name: "Izađi iz načina fokusa" })).toBeVisible();
  await expect(toggleRail).toBeHidden();
  await expect(page.getByRole("main")).toBeVisible();
  await axe(page);
  await page.keyboard.press("Escape");
  await expect(toggleRail).toBeVisible();
  console.log("Editor panel layouts, drawers, focus and axe passed in Chromium.");
} finally {
  await browser?.close();
  await app.close();
}
