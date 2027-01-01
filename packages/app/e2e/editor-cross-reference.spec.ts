import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { clickBarTool, pickAllTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import type { Locator } from "@playwright/test";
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
const tableId = manuscript.nodes.find(({ type }) => type === "table")!.id;

async function openWork(page: Page, document = manuscript) {
  const jcs = canonicalizeJcs(document);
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

for (const width of [1440, 400]) {
  test.describe(`Unakrsna uputnica at ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });
    test("inserts, follows and refreshes the table reference after Undo", async ({ page }) => {
      const editor = await openWork(page);
      await editor.locator("p").first().click();
      await page.keyboard.press("End");
      await page.keyboard.insertText("Vidi ");
      const insert = page.locator('button[data-tool="insert"]');
      if (await insert.isVisible()) await insert.click();
      else {
        // Folded by the prototype's fit(): "⋯" opens Svi alati, the folded tool one of its options.
        await pickAllTool(page, /^Umetni\b/u);
      }
      // The item carries its hint ("poglavlje, tablica, slika"), as the prototype's insert menu.
      await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Unakrsna uputnica/u }).click({ timeout: 5000 });

      const picker = page.getByRole("dialog", { name: "Unakrsna uputnica", exact: true });
      await expect(picker.getByRole("heading", { name: "Prikazi" })).toBeVisible();
      const bounds = await picker.boundingBox();
      expect(bounds?.width).toBeLessThanOrEqual(528);
      expect(bounds?.x).toBeGreaterThanOrEqual(0);
      expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(width);
      await expect(picker.getByRole("button", { name: /Slika 1.*Kompostište/ })).toBeVisible();
      await expect(picker.getByRole("heading", { name: "Formule" })).toBeVisible();
      await expect(picker.getByRole("button", { name: /Ispis 1.*Prosjek/ })).toBeVisible();
      await expect(picker.getByRole("button", { name: "Teorem 1" })).toBeVisible();
      await picker.getByRole("button", { name: /Tablica 1.*kompostiranje/ }).click();
      await expect(picker).toHaveCount(0);

      const marker = editor.locator("[data-cross-reference]");
      await expect(marker).toHaveAttribute("data-target-id", tableId);
      await expect(marker).toHaveText("Tablica 1");
      await expect(editor).toBeFocused();
      await marker.click();
      await expect(picker).toContainText("Tablica 1. Kućno kompostiranje po gradovima");
      await page.keyboard.press("Escape");
      await expect(marker).toBeFocused();
      await marker.press("Enter");
      await expect(picker).toContainText("Tablica 1. Kućno kompostiranje po gradovima");
      await picker.getByRole("button", { name: "Idi na cilj" }).click();
      await expect(picker).toHaveCount(0);
      await expect(editor.locator(`[data-node-id="${tableId}"].ProseMirror-selectednode`)).toBeVisible();
      await expect(editor).toBeFocused();
      await page.keyboard.press("Delete");
      await expect(marker).toHaveText("[referenca?]");

      // ED-POB-40: the window lists the broken reference, which leads to the place where it is repaired.
      await clickBarTool(page, "insert", /^Umetni\b/u);
      await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Unakrsna uputnica/u }).click();
      await picker.getByRole("region", { name: "Pokvarena upućivanja" }).getByRole("button", { name: /Iza „.*Vidi”/u }).click();
      await picker.getByRole("button", { name: "Promijeni cilj" }).click();
      await page.getByRole("dialog", { name: "Promijeni cilj" }).getByRole("button", { name: /Slika 1.*Kompostište/ }).click();
      await expect(marker).toHaveText("Slika 1");

      await page.keyboard.press("ControlOrMeta+z");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(marker).toHaveText("Tablica 1");
    });
  });
}

for (const width of [1440, 400]) {
  test.describe(`${width} px`, () => {
    const touch = width === 400;
    test.use({ hasTouch: touch });
    test(`ED-POB-126: the reference takes its target from the sheet at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const editor = await openWork(page);
      const first = editor.locator("p").first();
      await first.click();
      await page.keyboard.press("End");
      await page.keyboard.insertText("Vidi ");
      await clickBarTool(page, "insert", /^Umetni\b/u);
      await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Unakrsna uputnica/u }).click();
      await page.getByRole("dialog", { name: "Unakrsna uputnica", exact: true }).getByRole("button", { name: /^Odaberi na listu/u }).click();

      const cancel = page.getByRole("button", { name: "Odustani", exact: true });
      await expect(cancel).toBeFocused();
      expect((await cancel.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      const press = (target: Locator) => (touch ? target.tap() : target.click());
      if (touch) {
        // The message says what a finger does, and stands above the bottom menu.
        const says = page.getByRole("status").filter({ hasText: "Dodirnite tablicu" });
        await expect(says).not.toContainText("Esc");
        const [bar, menu] = [await says.boundingBox(), await page.getByRole("navigation", { name: "Dijelovi radnog prostora" }).boundingBox()];
        expect(bar).not.toBeNull();
        expect((bar?.y ?? 0) + (bar?.height ?? 0)).toBeLessThanOrEqual(menu?.y ?? 0);
      }
      await press(first);
      await expect(page.getByRole("status").filter({ hasText: "Ovdje nema ničega" })).toBeVisible();
      await press(editor.locator(`[data-node-id="${tableId}"]`).locator("td, th").first());
      await expect(cancel).toHaveCount(0);
      const marker = first.locator("[data-cross-reference]");
      await expect(marker).toHaveAttribute("data-target-id", tableId);
      await expect(marker).toHaveText("Tablica 1");
      await expect(editor).toBeFocused();

      // The keyboard's way, without a window: "@slika kompost" and Enter.
      await page.keyboard.type("i @slika kompost");
      await expect(page.getByRole("option", { name: /^Slika 1\. Kompostište/u })).toBeVisible();
      await page.keyboard.press("Enter");
      await expect(marker).toHaveText(["Tablica 1", "Slika 1"]);
      await expect(first).not.toContainText("@");
    });
  });
}

test("the command palette inserts a reference at the end of a rich document", async ({ page }) => {
  const editor = await openWork(page);
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText("Vidi ");
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.type("Unakrsna");
  await page.keyboard.press("Enter");
  const picker = page.getByRole("dialog", { name: "Unakrsna uputnica", exact: true });
  await picker.getByRole("button", { name: /Slika 1.*Kompostište/ }).click();
  await expect(editor.locator("p").last().locator("[data-cross-reference]")).toHaveText("Slika 1");
});

test("sheet lists all present V4 element types and fit at 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const editor = await openWork(page);
  // The contents is on the sheet from the start (prototype S.toc); the menu item would turn it off.
  const box = page.getByRole("navigation", { name: "Sadržaj na listu" });
  await expect(box.getByRole("heading", { name: "Popis tablica" })).toBeVisible();
  await expect(box.getByRole("button", { name: "Tablica 1. Kućno kompostiranje po gradovima" })).toBeVisible();
  await expect(box.getByRole("button", { name: "Slika 1. Kompostište u dvorištu" })).toBeVisible();
  // Prototype stem.js 137: the code listings follow under "Popis ispisa".
  await expect(box.getByRole("heading", { name: "Popis ispisa" })).toBeVisible();
  await expect(box.getByRole("button", { name: "Ispis 1. Prosjek" })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 640 });
  // Wait for the editor to replace desktop A4 geometry before measuring the phone layout.
  await expect(page.locator("main > .sheet[data-pages=paper]")).toBeVisible();
  await expect.poll(() => box.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  const bounds = await box.boundingBox();
  expect(bounds?.width).toBeLessThanOrEqual(320);
  for (const list of await box.getByRole("list").all()) {
    expect(await list.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  }
  await box.getByRole("button", { name: "Tablica 1. Kućno kompostiranje po gradovima" }).click();
  await expect(editor.locator(`[data-node-id="${tableId}"].ProseMirror-selectednode`)).toBeVisible();
  await expect(editor).toBeFocused();
});

test("the Word picker links to a first-level manuscript chapter at 430px", async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 844 });
  const document = structuredClone(manuscript);
  const heading = document.nodes.find(node => node.type === "heading");
  if (heading?.type !== "heading") throw new Error("Missing synthetic heading");
  heading.level = 1;
  heading.children = [{ type: "text", text: "Sintetičko glavno poglavlje", marks: [] }];
  const editor = await openWork(page, document);
  await expect(editor.locator(`h1[data-node-id="${heading.id}"]`)).toHaveText("Sintetičko glavno poglavlje");
  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.insertText("Vidi ");
  await clickBarTool(page, "insert", /^Umetni\b/u);
  await page.getByRole("dialog", { name: "Umetni", exact: true })
    .getByRole("button", { name: /^Unakrsna uputnica/u }).click();
  const picker = page.getByRole("dialog", { name: "Unakrsna uputnica", exact: true });
  await expect(picker).toBeVisible();
  await expect(picker.getByRole("heading", { name: "Poglavlja", exact: true })).toBeVisible();
  const chapter = picker.getByRole("button", { name: /Sintetičko glavno poglavlje/u });
  await expect(chapter).toBeVisible();
  await chapter.click();
  await expect(picker).toHaveCount(0);
  const marker = editor.locator("p").first().locator(`[data-cross-reference][data-target-id="${heading.id}"]`);
  await expect(marker).toHaveCount(1);
  await marker.press("Enter");
  await picker.getByRole("button", { name: "Idi na cilj", exact: true }).click();
  await expect(picker).toHaveCount(0);
  await expect(editor).toBeFocused();
  await expect.poll(() => editor.evaluate(field => {
    const node = getSelection()?.anchorNode;
    if (!node || !field.contains(node)) return null;
    const element = node instanceof Element ? node : node.parentElement;
    return element?.closest("h1")?.getAttribute("data-node-id") ?? null;
  })).toBe(heading.id);
});
