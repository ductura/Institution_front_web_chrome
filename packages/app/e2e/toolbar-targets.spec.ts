// ED-25 (NF2-P4, part): at 640 px and below every target of the student editor's toolbar is at least 44 × 44 px,
// the buttons of the bar and the menus beside it alike; wider screens keep the dense 32 px bar.
// Invented assignment, invented server.
import type { Locator } from "@playwright/test";
import { createHash } from "node:crypto";

import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { generatedDefaults } from "./fixtures/contract-api";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c25";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d25";
const SCOPE = "c".repeat(64);
const TAG = "izmisljena-oznaka-prijave-0025";
const PATH = `/aplikacija/rad/${ID}`;

async function server(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: { role: "student", institution: { displayName: "Izmišljeni fakultet" }, journalScope: SCOPE, sessionTag: TAG },
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Izmišljeni kolegij", assignments: [
      { id: ID, title: "Izmišljeni seminar o obalnim svjetionicima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  // evidence/open: the shared fake answers with the contract's own opened work (fixtures/test).
}

async function openEditor(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await server(page);
  await page.goto(PATH);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
}

/** The visible ones only: a tool folded into "Više" is not a target on the page. */
async function sizes(targets: Locator) {
  const out: { name: string; width: number; height: number }[] = [];
  for (const b of await targets.all()) {
    if (!(await b.isVisible())) continue;
    const box = await b.boundingBox();
    if (box) out.push({ name: (await b.getAttribute("aria-label")) ?? (await b.innerText()), width: box.width, height: box.height });
  }
  return out;
}

const barButtons = (page: Page) => page.getByRole("toolbar").first().getByRole("button");

test("at 390 px every toolbar target is at least 44 × 44 px", async ({ page }) => {
  await openEditor(page, 390);
  // The block style is one select now (the prototype's #blockStyle): a target of the bar like the buttons,
  // so the bar has undo, redo and the select where it had undo, redo and four style buttons.
  const toolbar = page.getByRole("toolbar").first();
  const bar = await sizes(toolbar.locator("button, select"));
  expect(bar.length).toBeGreaterThan(2);
  expect(bar.map((b) => b.name)).toEqual(expect.arrayContaining(["Stil odlomka"]));
  await expect.poll(() => toolbar.evaluate((el) => {
    const buttons = [...el.querySelectorAll("button, select")].filter((b) => b.getClientRects().length > 0);
    const boxes = buttons.map((b) => b.getBoundingClientRect());
    return {
      wraps: Math.max(...boxes.map((b) => b.top)) - Math.min(...boxes.map((b) => b.top)) > 2,
      overflow: Math.max(...boxes.map((b) => b.right)) > window.innerWidth,
    };
  })).toEqual({ wraps: false, overflow: false });
  await toolbar.getByRole("button", { name: "Više", exact: true }).click();
  const mobile = page.getByRole("dialog", { name: "Više", exact: true });
  await expect(mobile).toBeVisible();
  const menus = await sizes(mobile.locator('button[aria-haspopup="menu"]'));
  expect(menus.map((m) => m.name)).toEqual(expect.arrayContaining(["Izvezi ▾"]));
  const small = [...bar, ...await sizes(mobile.getByRole("button"))].filter((s) => s.width < 43.5 || s.height < 43.5);
  expect(small).toEqual([]);
});

test("phone overflow opens by keyboard, restores focus on Escape and runs Find", async ({ page }) => {
  await openEditor(page, 390);
  const more = page.getByRole("toolbar").first().getByRole("button", { name: "Više", exact: true });
  const overflow = page.getByRole("dialog", { name: "Više", exact: true });
  await expect(more).toHaveAttribute("aria-haspopup", "dialog");
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect(more).toHaveAttribute("aria-controls", /.+/u);
  const overflowId = (await more.getAttribute("aria-controls"))!;
  await more.press("Enter");
  await expect(overflow).toBeVisible();
  await expect(overflow).toHaveAttribute("id", overflowId);
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect(overflow.getByRole("button", { name: /Pomoć/ })).toBeVisible();
  await expect(overflow.getByRole("button", { name: /Naredbe/ })).toBeVisible();
  await expect(overflow.getByRole("button", { name: /Pregled ispisa/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(overflow).toBeHidden();
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect(more).toBeFocused();
  await more.press("Enter");
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await page.mouse.click(1, 1);
  await expect(overflow).toBeHidden();
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await more.press("Enter");
  await overflow.getByRole("button", { name: "Traži", exact: true }).press("Enter");
  await expect(overflow).toBeHidden();
  await expect(page.locator("[data-find-replace]").getByRole("searchbox")).toBeFocused();
});

test("the wider toolbar keeps the user's tools at 768, 1100 and 1280 px", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ductura.toolbar.prefs.v1", JSON.stringify({ order: [], off: ["italic"], look: "icons" })));
  await openEditor(page, 768);
  const toolbar = page.getByRole("toolbar").first();
  for (const width of [768, 1100, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(toolbar.getByRole("button", { name: "Kurziv", exact: true })).toHaveCount(0);
    const more = toolbar.getByRole("button", { name: "Više", exact: true });
    await more.click();
    const menu = page.getByRole("menu", { name: "Više", exact: true });
    await expect(menu.getByRole("menuitem", { name: /^Kurziv\b/u })).toBeVisible();
    // ED-CIJELI: as the prototype's fit(), Izvezi and Naredbe fold into Više before a writing tool: each is on the bar or in Više.
    for (const [tool, name] of [["export", /^Izvezi\b/u], ["commands", /^Naredbe\b/u]] as const) {
      if (!(await page.locator(`button[data-tool=${tool}]`).isVisible())) await expect(menu.getByRole("menuitem", { name })).toBeVisible();
    }
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
  }
});

test("a row tool folded into Više still opens from there, under Više", async ({ page }) => {
  await openEditor(page, 660);
  const toolbar = page.getByRole("toolbar").first();
  const more = toolbar.getByRole("button", { name: "Više", exact: true });
  // ED-CIJELI: Fokus is the least needed tool of the prototype's row (TL weight 15): the first to fold.
  await expect(page.locator("[data-student-tools] button[data-tool=focus]")).toBeHidden();
  const folded = await page.locator("[data-student-tools] [data-folded]").evaluateAll((tools) => tools.map((t) => t.getAttribute("data-tool")));
  // Izvezi (28) folds right after the lists and before any writing tool, so at this width it is in Više too.
  expect(folded).toEqual(expect.arrayContaining(["focus", "export"]));
  await more.click();
  await page.getByRole("menu", { name: "Više", exact: true }).getByRole("menuitem", { name: /^Izvezi\b/u }).click();
  const view = page.getByRole("menu", { name: "Izvezi", exact: true });
  await expect(view).toBeVisible();
  // It opens under Više (kept inside the window), not at the corner of the page where the folded button has no box.
  const [moreBox, viewBox] = [await more.boundingBox(), await view.boundingBox()];
  expect(viewBox!.y).toBeGreaterThanOrEqual(moreBox!.y + moreBox!.height - 2);
  expect(viewBox!.x).toBeLessThanOrEqual(moreBox!.x + moreBox!.width);
  expect(viewBox!.x + viewBox!.width).toBeGreaterThanOrEqual(moreBox!.x);
  await page.keyboard.press("Escape");
  await expect(view).toBeHidden();
  // A plain button folded into Više does what it does on the bar.
  await more.click();
  await page.getByRole("menu", { name: "Više", exact: true }).getByRole("menuitem", { name: /^Način fokusa\b/u }).click();
  await expect(page.locator('[data-focus="true"]')).toBeVisible();
});

test("at 1280 px the bar stays dense", async ({ page }) => {
  await openEditor(page, 1280);
  const bar = await sizes(barButtons(page));
  expect(bar.length).toBeGreaterThan(3);
  expect(bar.every((s) => s.height < 40)).toBe(true);
});

test("the wide toolbar uses the prototype groups, colours and real writing commands", async ({ page }, testInfo) => {
  test.setTimeout(75_000);
  const opened = generatedDefaults().operation("POST", "/api/v1/evidence/open")?.answer?.body;
  expect(opened).toBeTruthy();
  const document = JSON.stringify({ nodes: [{
    children: [{ marks: [], text: "„Primjer citata”", type: "text" }],
    id: "c805c8ab-f245-467a-bb39-b714cbd44304", type: "paragraph",
  }], schemaVersion: 4, sources: [] });
  await page.route("**/api/v1/evidence/open", (route) => route.fulfill({ json: {
    ...JSON.parse(opened!),
    currentRevision: 1, lastSequenceTo: 0, headSegmentHash: null,
    schemaVersion: undefined, workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
    documentHash: createHash("sha256").update(document).digest("hex"), document: Buffer.from(document).toString("base64"),
  } }));
  await page.route("**/api/v1/evidence/commit", () => { /* Keep these changes in the local test document. */ });
  await openEditor(page, 1912);

  const surface = page.locator("[data-student-tools]");
  const row = surface.locator("xpath=ancestor::*[@data-editor-chrome][1]");
  await expect(row).toHaveCSS("background-color", "rgb(41, 42, 40)");
  await expect(row).toHaveCSS("background-image", "none");
  const core = surface.getByRole("toolbar");
  await expect(core.locator("[data-toolbar-action]:visible")).toHaveCount(8);
  expect(await core.locator("[data-toolbar-action]:visible").evaluateAll((buttons) => buttons.map((button) => button.getAttribute("data-toolbar-action"))))
    .toEqual(["undo", "redo", "bold", "italic", "marker", "bulletList", "numberedList", "quote"]);
  const visibleTools = surface.locator('button[data-tool]:visible');
  expect(await visibleTools.evaluateAll((buttons) => buttons.map((button) => button.getAttribute("data-tool"))))
    .toEqual(["cite", "comment", "hole", "marks", "insert", "convert", "send", "find", "view", "export", "focus", "commands"]);
  const extent = await surface.evaluate((element) => {
    const visible = [...element.querySelectorAll('button[data-tool], [data-toolbar-action], select')]
      .filter((button) => button.getClientRects().length > 0);
    const first = visible[0]!.getBoundingClientRect();
    const last = visible.at(-1)!.getBoundingClientRect();
    return { center: (first.left + last.right) / 2, viewportCenter: window.innerWidth / 2 };
  });
  expect(Math.abs(extent.center - extent.viewportCenter)).toBeLessThan(12);
  await row.screenshot({ path: testInfo.outputPath("traka-tamna.png") });

  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await editor.getByText("„Primjer citata”", { exact: true }).click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+End");
  await core.getByRole("button", { name: "Marker" }).click();
  await page.getByRole("dialog", { name: "Marker" }).getByRole("button", { name: /^Marker:/u }).first().click();
  await expect(editor.locator("mark").first()).toHaveText("„Primjer citata”");

  const edit = surface.getByRole("button", { name: /^Uredi\b/u });
  await edit.click();
  await page.getByRole("menuitem", { name: /^Označeno u blok-citat/u }).click();
  const quote = editor.locator('[data-block="quote"]');
  await expect(quote).toHaveText("Primjer citata");
  await quote.click();
  await edit.click();
  await page.getByRole("menuitem", { name: /^Blok-citat u odlomak/u }).click();
  await expect(quote).toHaveCount(0);
  await expect(editor).toContainText("„Primjer citata”");

  await editor.getByText("„Primjer citata”").click();
  await surface.getByRole("button", { name: /^Umetni\b/u }).click();
  await page.getByRole("menuitem", { name: /inačic/iu }).click();
  await expect(editor.locator("[data-variant-group]")).toHaveCount(2);
  await edit.click();
  await page.getByRole("menuitem", { name: /^Zadrži samo ovu inačicu/u }).click();
  await expect(editor.locator("[data-variant-group]")).toHaveCount(0);
  await expect(editor.getByText("„Primjer citata”")).toHaveCount(1);

  const skipToText = page.getByRole("link", { name: "Preskoči na tekst rada", exact: true });
  await skipToText.focus();
  await page.keyboard.press("Enter");
  await expect(editor).toBeFocused();

  const focusMode = surface.getByRole("button", { name: "Način fokusa", exact: true });
  await focusMode.click();
  await expect(page.locator('[data-focus="true"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(focusMode).toBeFocused();

  await surface.getByRole("button", { name: "Naredbe", exact: true }).click();
  const search = page.getByRole("combobox", { name: "Naredba, poglavlje ili izvor" });
  await expect(search).toHaveAttribute("placeholder", "Upišite naredbu, poglavlje ili izvor");
  await search.fill("Word");
  await expect(page.getByRole("option", { name: /Word \(\.docx\)/u })).toBeEnabled();
  await page.keyboard.press("Escape");

  await surface.getByRole("button", { name: /^Prikaz\b/u }).click();
  await page.getByRole("menuitem", { name: /Svijetla/u }).click();
  await expect(row).toHaveCSS("background-color", "rgb(250, 249, 246)");
  await row.screenshot({ path: testInfo.outputPath("traka-svijetla.png") });
});
