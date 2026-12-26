// ED-POB-96: a footnote, a citation, a link and a cross-reference change in the small window beside their place, never in
// a dialog over the page; on a phone the fields open as a sheet, above the keyboard. Every value is invented.
import { createHash } from "node:crypto";
import type { Locator } from "@playwright/test";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const id = (n: number) => `00000000-0000-4000-8000-0000000009${String(n).padStart(2, "0")}`;
const plain = (text: string) => ({ type: "text", text, marks: [] as object[] });
const book = (n: number, family: string, title: string) => ({
  id: id(n), type: "book", authors: [{ kind: "person", family, given: "Ana" }], year: 2020, title, place: "Zagreb", publisher: "Ogledna naklada",
});
const document = {
  ...FIXTURE_V4,
  sources: [book(1, "Oglednić", "Ogledna knjiga"), book(2, "Primjerić", "Druga knjiga")],
  nodes: [
    { type: "heading", id: id(10), level: 1, children: [plain("Ogledni rad")] },
    { type: "heading", id: id(11), level: 2, children: [plain("Prvi vrt")] },
    { type: "heading", id: id(12), level: 2, children: [plain("Drugi vrt")] },
    { type: "paragraph", id: id(13), children: [
      plain("Vrt raste"), { type: "footnote", text: "Stara napomena." }, plain(" kako piše "),
      { type: "citation", sourceId: id(1), locator: "14" }, plain(", vidi "), { type: "crossReference", targetId: id(11) }, plain(" i "),
      { type: "text", text: "poveznicu", marks: [{ href: "https://primjer.invalid/", type: "link" }] }, plain(" za kraj."),
    ] },
  ],
};

async function openWork(page: Page) {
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
      documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

const popover = (page: Page, name: string) => page.locator(`div[role="dialog"][aria-label="${name}"]`);

/** The window stands at its place: inside the viewport and right above or below the mark. */
async function expectBeside(window: Locator, mark: Locator) {
  await expect.poll(async () => {
    const [w, m] = [await window.boundingBox(), await mark.boundingBox()];
    const size = window.page().viewportSize()!;
    if (!w || !m || w.x < 0 || w.y < 0 || w.x + w.width > size.width || w.y + w.height > size.height) return "outside";
    return Math.min(Math.abs(w.y - (m.y + m.height)), Math.abs(m.y - (w.y + w.height))) < 30 ? "beside" : "far";
  }).toBe("beside");
}

test.describe("on a computer", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("the footnote's text changes beside its mark; a click back into the text keeps it", async ({ page }) => {
    const editor = await openWork(page);
    const mark = editor.locator("[data-footnote]");
    await mark.click();
    await page.getByRole("button", { name: "Uredi", exact: true }).click();
    const window = popover(page, "Fusnota 1");
    await expect(window.getByLabel("Tekst fusnote")).toBeFocused();
    await expectBeside(window, mark);
    await page.keyboard.press("End");
    await page.keyboard.type(" Dopuna.");
    await editor.locator("h2").first().click();
    await expect(window).toHaveCount(0);
    await expect(mark).toHaveAttribute("data-text", "Stara napomena. Dopuna.");
    await page.keyboard.press("Control+z");
    await expect(mark).toHaveAttribute("data-text", "Stara napomena.");
  });

  test("hovering a mark says what it holds, without a click (ED-POB-02)", async ({ page }) => {
    const editor = await openWork(page);
    const card = page.getByRole("tooltip");
    for (const [selector, said] of [["[data-footnote]", "Stara napomena."], [".cite", "Ogledna knjiga"],
      ["[data-cross-reference]", "Prvi vrt"], ["a[href]", "https://primjer.invalid/"]] as const) {
      await editor.locator(selector).first().hover();
      await expect(card.filter({ hasText: said })).toBeVisible();
    }
    await page.mouse.move(0, 0);
    await expect(card).toHaveCount(0);
    // Keyboard focus says the same.
    await page.keyboard.press("Shift");
    await editor.locator("[data-footnote]").focus();
    await expect(card.filter({ hasText: "Stara napomena." })).toBeVisible();
  });

  test("a double click on a footnote and a citation goes straight to editing (ED-POB-02)", async ({ page }) => {
    const editor = await openWork(page);
    await editor.locator("[data-footnote]").dblclick();
    const note = popover(page, "Fusnota 1");
    await expect(note.getByLabel("Tekst fusnote")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(note).toHaveCount(0);
    await editor.locator("[data-citation]").dblclick();
    await expect(popover(page, "Navod je povezan s izvorom").getByLabel("Stranica")).toBeFocused();
  });

  test("the citation takes another source and a page beside its place", async ({ page }) => {
    const editor = await openWork(page);
    const cite = editor.locator("[data-citation]");
    await expect(cite).toHaveAttribute("data-cite-label", /Oglednić/u);
    await cite.click();
    const window = popover(page, "Navod je povezan s izvorom");
    await window.getByText("Promijeni izvor").click();
    await window.getByRole("searchbox").or(window.getByRole("combobox")).first().fill("Primjer");
    await window.getByRole("option", { name: /Primjerić/u }).click();
    await expect(cite).toHaveAttribute("data-cite-label", /Primjerić/u);
    // Still open, on the new source, with the page to check.
    await expect(window).toContainText("Druga knjiga");
    await expectBeside(window, cite);
    await window.getByLabel("Stranica").fill("20");
    await page.keyboard.press("Enter");
    await expect(cite).toHaveAttribute("data-locator", "20");
    await expect(window).toHaveCount(0);
  });

  test("a window that grows stays on the screen", async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 620 });
    const editor = await openWork(page);
    await editor.locator("[data-citation]").click();
    const window = popover(page, "Navod je povezan s izvorom");
    await window.getByText("Promijeni izvor").click();
    await expect.poll(async () => { const box = (await window.boundingBox())!; return box.y >= 0 && box.y + box.height <= 620; }).toBe(true);
    await window.getByRole("searchbox").or(window.getByRole("combobox")).first().click();
    await expect(window.getByRole("option", { name: /Primjerić/u })).toBeInViewport();
  });

  test("the citation opens from the toolbar too, with the cursor beside it", async ({ page }) => {
    const editor = await openWork(page);
    await editor.locator("p").last().click({ position: { x: 4, y: 8 } });
    await page.keyboard.press("Home");
    const tool = page.getByRole("button", { name: "Navod ▾", exact: true });
    for (let i = 0; i < 24 && !(await tool.isVisible()); i++) await page.keyboard.press("ArrowRight");
    await tool.click();
    await page.getByRole("menuitem", { name: "Stranica i potvrda" }).click();
    await expectBeside(popover(page, "Navod je povezan s izvorom"), editor.locator("[data-citation]"));
  });

  test("the link's address and text change beside it", async ({ page }) => {
    const editor = await openWork(page);
    const link = editor.locator("a[href]");
    await link.click();
    await popover(page, "Poveznica").getByRole("button", { name: "Uredi" }).click();
    const window = popover(page, "Poveznica");
    await expect(window.locator("input").first()).toBeFocused();
    await expectBeside(window, link);
    await window.locator("input").first().fill("drugi.invalid/vrt");
    await window.getByLabel("Tekst").fill("stranicu o vrtu");
    await window.getByRole("button", { name: "Spremi" }).click();
    await expect(link).toHaveText("stranicu o vrtu");
    await expect(link).toHaveAttribute("href", "https://drugi.invalid/vrt");
  });

  test("the cross-reference is pointed to another chapter where it stands", async ({ page }) => {
    const editor = await openWork(page);
    const reference = editor.locator("[data-cross-reference]");
    await reference.click();
    await page.getByRole("button", { name: "Promijeni cilj" }).click();
    const window = popover(page, "Promijeni cilj");
    await expectBeside(window, reference);
    await window.getByRole("button", { name: /Drugi vrt/u }).click();
    await expect(reference).toHaveAttribute("data-target-id", id(12));
    await expect(window).toHaveCount(0);
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a long press shows what a mark holds and opens nothing (ED-POB-02)", async ({ page }) => {
    const editor = await openWork(page);
    const touch = await page.context().newCDPSession(page);
    for (const [selector, said] of [["[data-footnote]", "Stara napomena."], [".cite", "Ogledna knjiga"]] as const) {
      const mark = editor.locator(selector).first();
      await mark.scrollIntoViewIfNeeded();
      const box = (await mark.boundingBox())!;
      const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
      await expect(page.getByRole("tooltip").filter({ hasText: said })).toBeVisible();
      await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect(page.getByRole("tooltip").filter({ hasText: said })).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByRole("menu")).toHaveCount(0);
    }
  });

  test("the note and the link change in a sheet, above the keyboard", async ({ page }) => {
    const editor = await openWork(page);
    await editor.locator("[data-footnote]").tap();
    await page.getByRole("button", { name: "Uredi", exact: true }).tap();
    await expect(page.locator("dialog[open]").getByLabel("Tekst fusnote")).toBeVisible();
    await page.locator("dialog[open]").getByRole("button", { name: "Odustani" }).tap();
    await editor.locator("a[href]").tap();
    await popover(page, "Poveznica").getByRole("button", { name: "Uredi" }).tap();
    await expect(page.locator("dialog[open]").getByLabel("Tekst")).toBeVisible();
  });
});

test.describe("the right-click menu on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("stands whole above the bottom dock (NAR-5)", async ({ page }) => {
    const editor = await openWork(page);
    const dock = page.locator('[data-student-dock=""]');
    await expect(dock).toBeVisible();
    const foot = (await dock.boundingBox())!.y;
    const menu = page.getByRole("menu");
    const openAt = async (y: number) => {
      await editor.locator("p").first().evaluate((el, clientY) => el.dispatchEvent(new MouseEvent("contextmenu",
        { bubbles: true, cancelable: true, clientX: 100, clientY })), y);
      await expect(menu).toBeVisible();
      await menu.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
      return (await menu.boundingBox())!;
    };
    // Opened where it would fit in the window but not above the dock.
    const { height } = await openAt(100);
    await page.keyboard.press("Escape");
    const box = await openAt(foot - height + 20);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(foot);
  });
});
