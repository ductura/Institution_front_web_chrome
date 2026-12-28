// ED-25, ED-STUD-KONTROLE-IMENA: the sample's phone icons keep their 36 x 38 px face
// inside separate 44 x 44 px touch targets. Wider screens keep the dense bar.
// Invented assignment, invented server.
import type { Locator } from "@playwright/test";
import { createHash } from "node:crypto";
import { allTools, clickBarTool, pressTool, enterTool } from "./fixtures/bar-tool";

import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { generatedDefaults } from "./fixtures/contract-api";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c25";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d25";
const SCOPE = "c".repeat(64);
const TAG = "f".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function server(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o obalnim svjetionicima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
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

// ED-STUD-KONTROLE-IMENA: check the computed accessible name, including
// names supplied by a label or aria-labelledby, not just visible button text.
async function expectNamedTools(surface: Locator) {
  for (const role of ["button", "combobox", "option", "searchbox", "textbox"] as const) {
    await expect(surface.getByRole(role, { name: /^\s*$/u }), `Unnamed ${role} in the writing tools`).toHaveCount(0);
  }
}

const barButtons = (page: Page) => page.getByRole("toolbar").first().getByRole("button");

test.describe("phone touch targets", () => {
  test.use({ hasTouch: true });
  for (const width of [390, 400]) {
    test(`at ${width} px every toolbar target is at least 44 px square`, async ({ page }) => {
      await checkTouchTargets(page, width);
    });
  }
});

async function checkTouchTargets(page: Page, width: number) {
  await openEditor(page, width);
  const row = page.locator("[data-student-tools]");
  const bar = await expectTouchRow(row);
  // The style button, Više and Fokus remain available even when history moves into Više. ED-OGL-12: the style control
  // is the sample's button named by the current style ("Tekst" here), opening Stil odlomka.
  expect(bar.map((b) => b.name)).toEqual(expect.arrayContaining(["Tekst", "Svi alati i naredbe"]));
  await expect(row.locator('button[data-toolbar-action="block"]')).toBeVisible();
  await expect(row.locator('button[data-tool="focus"]')).toBeVisible();
  const more = row.getByRole("button", { name: "Svi alati i naredbe", exact: true });
  // The transparent edge must activate Više itself, not the adjacent action.
  const point = await more.evaluate(button => {
    const box = button.getBoundingClientRect();
    return { x: box.left + 2, y: box.top + box.height / 2 };
  });
  await page.touchscreen.tap(point.x, point.y);
  const palette = allTools(page);
  await expect(palette.dialog).toBeVisible();
  // A folded tool of the editing group is still there to use.
  if (!bar.some((b) => b.name === "Poništi")) await expect(palette.list.getByRole("option", { name: /^Poništi/u }).first()).toBeVisible();
  // Izvezi is folded on a phone; Svi alati opens the sample's window "Izvoz rada" (ED-PARITET-STUDENT).
  await pressTool(page, palette.list.getByRole("option", { name: /^Izvoz rada\b/u }).first());
  const exporting = page.getByRole("dialog", { name: "Izvoz rada", exact: true });
  await expect(exporting).toBeVisible();
  const items = await sizes(exporting.locator("button:has(b)"));
  expect(items.length).toBeGreaterThan(0);
  expect(items.filter((s) => s.height < 43.5)).toEqual([]);

  await page.keyboard.press("Escape");
  await expect(exporting).toBeHidden();
  await more.tap();
  await pressTool(page, palette.list.getByRole("option", { name: /^Čitanje\b/u }).first());
  await expect(page.locator(".editor-surface .ProseMirror").first()).toHaveAttribute("contenteditable", "false");
  await expect(more).toBeVisible();
  await expect(row.getByRole("button", { name: "Pregled rada", exact: true })).toBeVisible();
  await expect(row.locator('[data-tool="focus"]')).toBeVisible();
  await expectTouchRow(row);
}

async function expectTouchRow(row: Locator) {
  await expect.poll(() => row.evaluate((el) => {
    const buttons = [...el.querySelectorAll("button, select")].filter((b) => b.getClientRects().length > 0);
    const boxes = buttons.map((b) => b.getBoundingClientRect());
    return {
      wraps: Math.max(...boxes.map((b) => b.top)) - Math.min(...boxes.map((b) => b.top)) > 2,
      overflow: boxes.some(b => b.left < 0 || b.right > window.innerWidth),
      overlap: boxes.some((b, i) => boxes.slice(i + 1).some(other => b.left < other.right && other.left < b.right)),
    };
  })).toEqual({ wraps: false, overflow: false, overlap: false });
  await expectNamedTools(row);
  const targets = await sizes(row.locator("button, select"));
  expect(targets.filter((s) => s.width < 44 || s.height < 44)).toEqual([]);
  // The whole 44 px answers a touch: 1 px inside each edge the point still belongs to that button, not to its neighbour.
  const missed = await row.evaluate((el) => [...el.querySelectorAll("button, select")]
    .filter((b) => b.getClientRects().length > 0)
    .flatMap((b) => {
      const r = b.getBoundingClientRect();
      const middle = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      const points = [
        { edge: "top", x: middle.x, y: r.top + 1 }, { edge: "bottom", x: middle.x, y: r.bottom - 1 },
        { edge: "left", x: r.left + 1, y: middle.y }, { edge: "right", x: r.right - 1, y: middle.y },
      ];
      return points.filter((p) => !b.contains(document.elementFromPoint(p.x, p.y)))
        .map((p) => `${b.getAttribute("aria-label") ?? b.textContent}: ${p.edge}`);
    }));
  expect(missed).toEqual([]);
  return targets;
}

test("phone Više opens by keyboard, restores focus on Escape, closes outside and runs Find", async ({ page }) => {
  await openEditor(page, 390);
  const more = page.locator("[data-student-tools]").getByRole("button", { name: "Svi alati i naredbe", exact: true });
  const palette = allTools(page);
  const menu = palette.dialog;
  await expect(more).toHaveAttribute("aria-haspopup", "dialog");
  await more.press("Enter");
  await expect(menu).toBeVisible();
  await expect(palette.search).toBeVisible();
  await expectNamedTools(menu);
  await expect(palette.list.getByRole("option", { name: "Naredbe", exact: true })).toHaveCount(0);
  await expect(palette.list.getByRole("option", { name: /^Pronađi/u }).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(more).toBeFocused();
  await more.press("Enter");
  await expect(menu).toBeVisible();
  // The phone sheet spans the viewport width. Only the strip above it is outside.
  await expect.poll(async () => (await menu.boundingBox())?.y ?? 0).toBeGreaterThan(1);
  const sheet = (await menu.boundingBox())!;
  await page.mouse.click(sheet.x + sheet.width / 2, sheet.y / 2);
  await expect(menu).toBeHidden();
  await more.press("Enter");
  // The search field has focus; the first match of "Pronađi" is highlighted; Enter opens its step and the next one runs it.
  await palette.search.fill("Pronađi");
  await expect(palette.list.getByRole("option", { name: /^Pronađi/u, selected: true })).toBeVisible();
  await enterTool(page);
  await expect(menu).toBeHidden();
  await expect(page.locator("[data-find-replace]").getByRole("searchbox")).toBeFocused();
});

test("the wider toolbar keeps the user's tools at 768, 1100 and 1280 px", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ductura.toolbar.prefs.v1", JSON.stringify({ order: [], off: ["italic"], look: "icons" })));
  await openEditor(page, 768);
  const toolbar = page.getByRole("toolbar").first();
  for (const width of [768, 1100, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(toolbar.getByRole("button", { name: "Kurziv", exact: true })).toHaveCount(0);
    const more = toolbar.getByRole("button", { name: "Svi alati i naredbe", exact: true });
    await expect(more).toBeVisible();
    await expectNamedTools(toolbar);
    await more.click();
    const list = allTools(page).list;
    await expect(list.getByRole("option", { name: /^Kurziv\b/u }).first()).toBeVisible();
    // The palette itself replaces Naredbe. It must not offer a recursive command.
    await expect(allTools(page).search).toBeVisible();
    if (!(await page.locator("button[data-tool=export]").isVisible())) {
      await expect(list.getByRole("option", { name: /^Izvoz rada\b/u }).first()).toBeVisible();
    }
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
  }
});

test("a row tool folded into Više still opens from there", async ({ page }) => {
  await openEditor(page, 660);
  const toolbar = page.getByRole("toolbar").first();
  const more = toolbar.getByRole("button", { name: "Svi alati i naredbe", exact: true });
  await expect(page.locator("[data-student-tools] button[data-tool=focus]")).toBeVisible();
  await expect(page.locator('header button[data-tool-bar="focus"]')).toHaveCount(0);
  const folded = await page.locator("[data-student-tools] [data-folded]").evaluateAll((tools) => tools.map((t) => t.getAttribute("data-tool")));
  // Izvezi (28) folds before any writing tool, so at this width it is in Više.
  expect(folded).toEqual(expect.arrayContaining(["export"]));
  await more.click();
  await pressTool(page, allTools(page).list.getByRole("option", { name: /^Izvoz rada\b/u }).first());
  // It opens the sample's window (ED-PARITET-STUDENT), whole inside the page. The test below keeps the place of a menu
  // opened from Više (Pomoć).
  const exporting = page.getByRole("dialog", { name: "Izvoz rada", exact: true });
  await expect(exporting).toBeVisible();
  await expect(exporting).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(exporting).toBeHidden();
  // A plain button folded into Više does what it does on the bar.
  await more.click();
  await pressTool(page, allTools(page).list.getByRole("option", { name: /^Pronađi/u }).first());
  await expect(page.getByRole("searchbox", { name: "Traži…" })).toBeVisible();
});

test("Pomoć folded into Više opens its own menu under Više, and its items work", async ({ page }) => {
  await openEditor(page, 660);
  const toolbar = page.getByRole("toolbar").first();
  const more = toolbar.getByRole("button", { name: "Svi alati i naredbe", exact: true });
  // Where Pomoć folds depends on the fonts' widths, and below 641 px the phone bar hides it: widen the row's tools
  // until the bar has folded Pomoć into Više.
  const helpTool = page.locator('[data-student-tools] > [data-tool="help"]');
  // The CSP forbids a style tag, but not the CSSOM; the bar fits itself again when the window changes.
  const spread = (half: number) => page.evaluate((px) => {
    for (const tool of document.querySelectorAll<HTMLElement>("[data-student-tools] > [data-tool]")) {
      if (px > 0) tool.style.setProperty("margin-inline", `${px}px`, "important");
      else tool.style.removeProperty("margin-inline");
    }
    window.dispatchEvent(new Event("resize"));
  }, half);
  await page.evaluate(() => document.fonts.ready);
  let folded = false;
  for (const gap of [0, 12, 24, 48, 96, 160]) {
    if (gap > 0) await spread(gap / 2);
    folded = await expect(helpTool).toHaveAttribute("data-folded", "", { timeout: 2_000 }).then(() => true, () => false);
    if (folded) break;
  }
  expect(folded).toBe(true);
  // Back to the bar's own spacing: a fold stays until the width changes, and Više lists only what it holds.
  await spread(0);
  await expect(helpTool).toHaveAttribute("data-folded", "");
  await more.click();
  // Named like on the bar, a menu of its own (no "▾" of the bar's button).
  await pressTool(page, allTools(page).list.getByRole("option", { name: /^Pomoć(\s*›)?$/u }).first());
  const help = page.getByRole("menu", { name: "Pomoć", exact: true });
  await expect(help).toBeVisible();
  await expect(help.getByRole("menuitem").first()).toBeFocused();
  const [moreBox, helpBox] = [await more.boundingBox(), await help.boundingBox()];
  expect(helpBox!.y).toBeGreaterThanOrEqual(moreBox!.y + moreBox!.height - 2);
  await help.getByRole("menuitem", { name: "Pomoć u tekstu", exact: true }).click();
  await expect(help).toBeHidden();
  await expect(page.getByRole("dialog", { name: /^Što Ductura podcrtava/u })).toBeVisible();
});

test("at 1280 px the bar stays dense", async ({ page }) => {
  await openEditor(page, 1280);
  const bar = await sizes(barButtons(page));
  expect(bar.length).toBeGreaterThan(3);
  await expectNamedTools(page.getByRole("toolbar").first());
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
  // The sheet has a single toolbar of its own below the header.
  const bar = page.locator("header[data-one-bar]");
  await expect(bar).toHaveCount(1);
  await expect(bar.locator("[data-student-tools]")).toHaveCount(0);
  await expect(page.locator("[data-above-sheet] [data-student-tools]")).toHaveCount(1);
  await expect(bar).toHaveCSS("border-radius", "0px");
  await expect(page.locator("[data-above-sheet]")).toHaveCSS("border-radius", "0px");
  const barBox = (await bar.boundingBox())!;
  const rowBox = (await page.locator("[data-above-sheet]").boundingBox())!;
  const sheetBox = (await page.locator("main .sheet").first().boundingBox())!;
  expect(rowBox.y).toBeGreaterThanOrEqual(barBox.y + barBox.height - 1);
  expect(rowBox.y + rowBox.height).toBeLessThanOrEqual(sheetBox.y + 1);
  const core = surface.getByRole("toolbar");
  const focus = surface.locator('button[data-tool="focus"]');
  await expect(focus).toBeVisible();
  await expect(bar.locator('button[data-tool-bar="focus"]')).toHaveCount(0);
  await expect(surface.locator('button[data-tool="hole"]')).toHaveAttribute("data-folded", "");
  // Više belongs to the formatting toolbar in the DOM but sits beside Fokus on the screen.
  const extent = await surface.evaluate((element) => {
    const tools = [...element.querySelectorAll('button[data-tool], [data-toolbar-action], select')]
      .filter((button) => button.getClientRects().length > 0)
      .map((button) => ({
        id: button.getAttribute("data-tool") ?? button.getAttribute("data-toolbar-action") ?? "style",
        box: button.getBoundingClientRect(),
      })).sort((a, b) => a.box.left - b.box.left);
    const centres = tools.map(({ box }) => box.top + box.height / 2);
    return {
      ids: tools.map(({ id }) => id),
      left: tools[0]!.box.left, right: tools.at(-1)!.box.right,
      heightDifference: Math.max(...centres) - Math.min(...centres),
      overlap: tools.some(({ box }, i) => i > 0 && tools[i - 1]!.box.right > box.left + 1),
    };
  });
  // ED-OGL-12: the style control is the "block" button. ED-TRAKA-OGLEDNI: as in the sample's row, subscript, superscript
  // and clear formatting (ED-OGL-17) are in Više, not on the bar. Uredjivac-paneli: numbered lists, footnote, table, comment
  // and special characters stand on it; alignment joins them in a work that stores it (v5).
  expect(extent.ids).toEqual(["undo", "redo", "block", "bold", "italic", "bulletList", "numberedList", "quote", "cite", "footnote", "table", "comment", "char", "insert", "more", "focus"]);
  expect(extent.heightDifference).toBeLessThanOrEqual(1);
  expect(extent.overlap).toBe(false);
  const mark = (await bar.getByRole("link", { name: /^Ductura/u }).first().boundingBox())!;
  expect(extent.left).toBeGreaterThanOrEqual(Math.max(mark.x + mark.width, rowBox.x));
  expect(extent.right).toBeLessThanOrEqual(rowBox.x + rowBox.width);
  await page.locator("[data-above-sheet]").screenshot({ path: testInfo.outputPath("alati-tamni.png") });
  await bar.screenshot({ path: testInfo.outputPath("traka-tamna.png") });
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await editor.getByText("„Primjer citata”", { exact: true }).click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+End");
  await core.getByRole("button", { name: "Svi alati i naredbe", exact: true }).click();
  const list = allTools(page).list;
  await expect(list.getByRole("option", { name: /^(?:Komentar|Komentiraj)\b/u }).first()).toBeEnabled();
  await expect(list.getByRole("option", { name: /^Numerirani popis\b/u }).first()).toBeEnabled();
  await list.getByRole("option", { name: /^Marker\b/u }).first().click();
  await page.getByRole("dialog", { name: "Marker" }).getByRole("button", { name: /^Marker:/u }).first().click();
  await expect(editor.locator("mark").first()).toHaveText("„Primjer citata”");

  // The bar refits as the block style changes: Uredi is taken from the bar or from Više, as a student would.
  const edit = { click: () => clickBarTool(page, "convert", /^Uredi$/u) };
  await edit.click();
  await page.getByRole("menuitem", { name: /^U blok-citat/u }).click();
  const quote = editor.locator('[data-block="quote"]');
  await expect(quote).toHaveText("Primjer citata");
  await quote.click();
  await edit.click();
  await page.getByRole("menuitem", { name: /^Blok-citat u odlomak/u }).click();
  await expect(quote).toHaveCount(0);
  await expect(editor).toContainText("„Primjer citata”");

  await editor.getByText("„Primjer citata”").click();
  await surface.getByRole("button", { name: /^Umetni\b/u }).click();
  await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Varijante odlomka/u }).click();
  await expect(editor.locator("[data-variant-group]")).toHaveCount(2);
  await edit.click();
  await page.getByRole("menuitem", { name: /^Zadrži samo ovu inačicu/u }).click();
  await expect(editor.locator("[data-variant-group]")).toHaveCount(0);
  await expect(editor.getByText("„Primjer citata”")).toHaveCount(1);

  const skipToText = page.getByRole("link", { name: "Preskoči na tekst rada", exact: true });
  await skipToText.focus();
  await page.keyboard.press("Enter");
  await expect(editor).toBeFocused();

  await focus.click();
  await expect(page.locator('[data-focus="true"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(focus).toBeFocused();

  if (await page.locator("button[data-tool=commands]").isVisible()) await page.locator("button[data-tool=commands]").click();
  else await core.getByRole("button", { name: "Svi alati i naredbe", exact: true }).click();
  const search = page.getByRole("combobox", { name: "Pretraži naredbe" });
  await expect(search).toHaveAttribute("placeholder", "Što želite napraviti?");
  await search.fill("docx");
  // The Word download is listed under the sample's own name.
  await expect(page.getByRole("option", { name: /Preuzmi DOCX/u })).toBeEnabled();
  await page.keyboard.press("Escape");

  const paper = () => bar.evaluate((element) => {
    // The bar itself is see-through; the colour behind it is the first painted ancestor's.
    for (let node: Element | null = element; node; node = node.parentElement) {
      const colour = getComputedStyle(node).backgroundColor;
      if (colour !== "rgba(0, 0, 0, 0)" && colour !== "transparent") return colour;
    }
    return "";
  });
  const darkBar = await paper();
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: /Svijetla/u }).click();
  // The light top bar follows the theme and is paper, never pure white (Daniel).
  await expect.poll(paper).not.toBe(darkBar);
  expect(await paper()).not.toMatch(/^rgba?\(255, 255, 255(, 1)?\)$/u);
  await bar.screenshot({ path: testInfo.outputPath("traka-svijetla.png") });
});
