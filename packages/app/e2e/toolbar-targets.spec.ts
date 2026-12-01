// ED-25 (NF2-P4, part): at 640 px and below every target of the student editor's toolbar is at least 44 × 44 px,
// the buttons of the bar and the menus beside it alike; wider screens keep the dense 32 px bar.
// Invented assignment, invented server.
import type { Locator } from "@playwright/test";

import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";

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
  await more.press("Enter");
  await expect(overflow).toBeVisible();
  await expect(overflow.getByRole("button", { name: /Pomoć/ })).toBeVisible();
  await expect(overflow.getByRole("button", { name: /Naredbe/ })).toBeVisible();
  await expect(overflow.getByRole("button", { name: /Pregled ispisa/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(overflow).toBeHidden();
  await expect(more).toBeFocused();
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
    await expect(page.locator("button[data-tool=export]")).toBeVisible();
    await expect(page.locator("button[data-command-trigger]")).toBeVisible();
    const more = toolbar.getByRole("button", { name: "Više", exact: true });
    await more.click();
    await expect(page.getByRole("menu", { name: "Više", exact: true }).getByRole("menuitem", { name: /^Kurziv\b/u })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
  }
});

test("at 1280 px the bar stays dense", async ({ page }) => {
  await openEditor(page, 1280);
  const bar = await sizes(barButtons(page));
  expect(bar.length).toBeGreaterThan(3);
  expect(bar.every((s) => s.height < 40)).toBe(true);
});
