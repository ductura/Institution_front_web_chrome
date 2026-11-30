// ED-PROTOTIP-USKLADI (1/2, raspored): the student's workspace in the prototype's measures
// (docs/prototip/editor/editor.css). With a fine pointer and the panels beside the sheet the controls
// are 32 px and the bars' word buttons have no frame; the text keeps its visible focus and on a phone
// every target stays 44 px. Invented assignment, invented server.
import { axe, hiddenFocus, setTheme } from "./a11y/check";

import { expect, test, type Page } from "./fixtures/test";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c52";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d42";
const SCOPE = "d".repeat(64);
const PATH = `/aplikacija/rad/${ID}`;

async function open(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: { role: "student", institution: { displayName: "Izmišljeni fakultet" }, journalScope: SCOPE, sessionTag: "izmisljena-oznaka-prijave-0201" },
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Izmišljeni kolegij", assignments: [
      { id: ID, title: "Izmišljeni seminar o gradskim vrtovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.goto(PATH);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  return editor;
}

const target = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--target").trim());

test.describe("ED-PROTOTIP-USKLADI izgled uređivača", () => {
  test("1280: 32 px controls, frameless bar words, the text's focus still visible", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const editor = await open(page);
    await expect(page.locator("html")).toHaveAttribute("data-editor-look", "");
    expect(await target(page)).toBe("32px");

    const history = page.getByRole("button", { name: "Povijest", exact: true });
    await expect(history).toBeVisible();
    expect((await history.boundingBox())!.height).toBe(32);
    await expect(history).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
    await expect(history).toHaveCSS("font-weight", "500");

    // The prototype draws no frame round the text (#ed:focus), but the app keeps a visible focus there (WCAG 2.4.7).
    await editor.focus();
    await page.keyboard.type("Izmišljena rečenica.");
    expect(await hiddenFocus(page)).toEqual([]);
  });

  test("1440: the tools are one row, as the prototype's #tools", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    const top = async (name: string) => (await page.getByRole("button", { name: new RegExp(`^${name}`) }).first().boundingBox())!.y;
    const first = await top("Umetni");
    for (const name of ["Izvezi", "Pomoć", "Naredbe"]) expect(Math.abs((await top(name)) - first)).toBeLessThanOrEqual(8);
    // "Pregled ispisa" stays the first entry of "Izvezi ▾"; on the bar it is not repeated.
    await expect(page.locator("[data-editor-chrome] [data-print-open]")).toBeHidden();
  });

  test("1440: the tools are the prototype's icons, each keeps its name and tells it on hover", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    for (const [tool, name] of [["insert", /^Umetni/], ["view", /^Prikaz/], ["export", /^Izvezi/], ["find", /^Traži/], ["commands", /^Naredbe/]] as const) {
      const button = page.locator(`[data-editor-chrome] button[data-tool="${tool}"]`);
      await expect(button).toBeVisible();
      await expect(button).toHaveAccessibleName(name);
      await expect(button).toHaveAttribute("title", name);
      expect(await button.evaluate((b) => {
        const icon = getComputedStyle(b, "::before");
        return { text: getComputedStyle(b).fontSize, icon: (icon.maskImage || icon.webkitMaskImage).startsWith("url(") };
      })).toEqual({ text: "0px", icon: true });
    }
  });

  test("1440: block style is one select, as the prototype", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const editor = await open(page);
    const style = page.getByRole("combobox", { name: "Stil odlomka" });
    await expect(style).toBeVisible();
    // One control, not four buttons: no paragraph or heading button is left on the bar.
    await expect(page.getByRole("button", { name: "Poglavlje", exact: true })).toHaveCount(0);
    // A new paragraph at the end of the text (the click may land in the work's title).
    await editor.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Izmišljeni naslov poglavlja");
    await expect(style).toHaveValue("paragraph");
    await style.selectOption({ label: "Poglavlje" });
    await expect(editor.locator("h2", { hasText: "Izmišljeni naslov poglavlja" })).toBeVisible();
    await expect(style).toHaveValue("heading2");
    await style.selectOption({ label: "Odlomak" });
    await expect(editor.locator("h2")).toHaveCount(0);
  });
  test("1440: the left column as the prototype: next step on top, rows without frames, \"…\" opens the chapter menu", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const editor = await open(page);
    // A new line at the end of the text (the click may land in the work's title).
    await editor.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Izmišljeni naslov poglavlja");
    await page.getByRole("combobox", { name: "Stil odlomka" }).selectOption({ label: "Poglavlje" });

    const rail = page.locator('aside[aria-label="Struktura rada"]');
    // "Sljedeći korak" is the first thing in the column, a card with the accent frame (prototype `.nx`), not inside Napredak.
    const card = rail.locator("[data-next-step]");
    await expect(card).toHaveCount(1);
    const cardBox = (await card.boundingBox())!;
    const outlineBox = (await rail.locator("nav .outline").boundingBox())!;
    expect(cardBox.y).toBeLessThan(outlineBox.y);

    // The structure rows are links on a soft ground, not framed 44 px boxes.
    const link = rail.locator(".outline__link").first();
    await expect(link).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
    expect((await link.boundingBox())!.height).toBeLessThan(44);

    // "…" on the chapter row puts the cursor there and opens "Više radnji" in the chapter sheet.
    const more = rail.getByRole("button", { name: /^Radnje za poglavlje: .*Izmišljeni naslov poglavlja/ });
    await expect(more).toBeVisible();
    await more.click();
    await expect(rail.getByRole("group", { name: "Više radnji nad poglavljem" })).toBeVisible();
  });
  test("1440: the top bar is the prototype's, in its order; Raspored is a quiet icon and Povijest rada is in Prikaz", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    // docs/prototip/editor: mark, title, Pisanje / Kako vidi nastavnik, Povijest, Prečaci, the sheet's colour, Predaja rada.
    const header = page.locator("[data-editor-chrome] header");
    const names = await header.locator("a, button, summary").evaluateAll((all) => all
      // Drawn controls only: the closed "Raspored" menu keeps its entries in the DOM, not on the screen.
      .filter((e) => e.checkVisibility({ visibilityProperty: true }))
      .map((e) => (e.textContent ?? "").replace(/\s+/g, " ").trim()));
    const order = [/^Ductura/, /^Pisanje/, /^Kako vidi nastavnik/, /^Povijest$/, /^Prečaci/, /^Raspored/, /^(Tamni|Bijeli) list/, /^Predaja rada/];
    expect(names).toHaveLength(order.length);
    order.forEach((pattern, i) => expect(names[i]).toMatch(pattern));

    // "Raspored" has no word on the bar: the prototype's quiet icon, still named and still opening its menu.
    const layout = header.locator("summary", { hasText: "Raspored" });
    expect(await layout.evaluate((s) => ({ text: getComputedStyle(s).fontSize, icon: getComputedStyle(s, "::before").maskImage.startsWith("url(") }))).toEqual({ text: "0px", icon: true });
    expect((await layout.boundingBox())!.height).toBeLessThanOrEqual(36);
    await layout.click();
    await expect(page.getByRole("button", { name: "Povijest i usporedba" })).toBeVisible();
    await layout.click();

    // The prototype's Prikaz menu has "Povijest rada": it opens the same dialog as the bar's "Povijest".
    await page.locator('[data-editor-chrome] button[data-tool="view"]').click();
    await page.getByRole("menuitem", { name: "Povijest rada" }).click();
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Povijest i usporedba" })).toBeVisible();
  });

  test("1440: the bar's right side as the prototype's, with icons, names and the same actions", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const editor = await open(page);
    const tools = await page.locator("[data-editor-chrome] [data-tool]").evaluateAll((all) => all
      .filter((e) => e.getClientRects().length > 0 && !e.closest("[role=menu]"))
      .map((e) => e.getAttribute("data-tool") ?? ""));
    // toolbar2.js: Navod, Komentar, Za provjeru, then the menus; Traži, Prikaz, Izvezi and Mirni način close the row.
    const order = ["cite", "comment", "hole", "marks", "insert", "convert", "find", "view", "export", "focus"];
    const at = order.map((id) => tools.indexOf(id));
    expect(at.every((i) => i >= 0), `missing in ${tools.join(",")}`).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);

    // Each is an icon with its word kept as the name and as the title; Traži starts the right group.
    const bar = page.locator("[data-editor-chrome]");
    for (const [id, name] of [["cite", "Navod"], ["comment", "Komentar"], ["hole", "Za provjeru"], ["focus", "Mirni način"], ["find", "Traži"], ["view", "Prikaz"], ["export", "Izvezi"]] as const) {
      const button = bar.locator(`button[data-tool="${id}"]`).first();
      await expect(button).toBeVisible();
      await expect(button).toContainText(name);
      await expect(button).toHaveAttribute("title", new RegExp(name));
      const icon = await button.evaluate((b) => { const s = getComputedStyle(b, "::before"); return (s.maskImage || s.webkitMaskImage).slice(0, 40); });
      expect(icon, `the ${id} icon`).toMatch(/^url\(/);
    }
    const left = (id: string) => bar.locator(`button[data-tool="${id}"]`).first().evaluate((b) => b.getBoundingClientRect().left);
    expect(await left("find")).toBeGreaterThan(await left("hole") + 300);

    // They still do what they did: Za provjeru leaves its mark, Komentar asks for a selection, Mirni način hides the panels.
    await editor.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Rečenica za provjeru");
    await bar.locator('button[data-tool="hole"]').click();
    await expect(editor).toContainText("?");
    await bar.locator('button[data-tool="comment"]').click();
    await expect(page.getByText("Označite dio teksta unutar jednog odlomka.")).toBeVisible();
    await bar.locator('button[data-tool="focus"]').click();
    await expect(page.locator('[data-focus="true"]').first()).toBeAttached();
  });
  test("1440: the right panel's tabs are the prototype's, in its order, each opens its own content", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    // The "Prvi koraci" guide opens by itself with the first work and lies over the bar; Escape closes it
    // (first-steps.spec.ts), so the clicks below reach the tabs.
    const guide = page.getByRole("region", { name: "Prvi koraci" });
    await guide.waitFor({ state: "visible", timeout: 5_000 }).catch(() => undefined);
    if (await guide.isVisible()) {
      await guide.getByRole("heading", { name: "Prvi koraci" }).press("Escape");
      await expect(guide).toBeHidden();
    }
    // right.js SHORT in the order of DEF.order: Izvori, Komentari, Pregled, Mentor, Asistent; the guide is no tab.
    const list = page.locator("[data-panel-scroll] [role=tablist]");
    await expect(list).toBeVisible();
    const tabs = list.getByRole("tab");
    await expect(tabs).toHaveCount(5);
    const names = (await tabs.evaluateAll((all) => all.map((t) => (t.firstChild?.textContent ?? "").trim())));
    expect(names).toEqual(["Izvori", "Komentari", "Pregled", "Mentor", "Asistent"]);

    // Plain words on the chrome ground, no pill; the open one has the accent line under it and weight 500.
    const look = await tabs.evaluateAll((all) => all.map((t) => {
      const s = getComputedStyle(t);
      return { radius: s.borderTopLeftRadius, height: t.getBoundingClientRect().height, weight: s.fontWeight, line: s.boxShadow, open: t.getAttribute("aria-selected") };
    }));
    for (const t of look) {
      expect(t.radius).toBe("0px");
      expect(t.height).toBeGreaterThanOrEqual(42);
    }
    const shown = look.filter((t) => t.open === "true");
    expect(shown).toHaveLength(1);
    expect(shown[0]!.weight).toBe("500");
    expect(shown[0]!.line).not.toBe("none");

    // Each tab opens its own tabpanel, one at a time, and keeps its name.
    for (let i = 0; i < 5; i++) {
      await tabs.nth(i).click();
      await expect(tabs.nth(i)).toHaveAttribute("aria-selected", "true");
      const panel = page.locator(`[role=tabpanel][aria-labelledby="${await tabs.nth(i).getAttribute("id")}"]`);
      await expect(panel).toBeVisible();
      expect(await page.locator("[data-panel-scroll] [role=tabpanel]").evaluateAll((all) => all.filter((p) => (p as HTMLElement).checkVisibility({ visibilityProperty: true })).length)).toBe(1);
    }

    // The panel's button sits after the last tab and keeps its name.
    const settings = page.locator("[data-panel-scroll]").getByRole("button", { name: /Prilagodi desni panel/u });
    await expect(settings).toBeVisible();
    expect((await settings.boundingBox())!.x).toBeGreaterThan((await tabs.last().boundingBox())!.x);
  });
  test("390: the targets stay 44 px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await open(page);
    expect(await target(page)).toBe("44px");
  });

  for (const theme of ["dark", "light"] as const) {
    test(`axe 1280 ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await open(page);
      await setTheme(page, theme);
      await axe(page, test.info(), `ed-prototip-izgled-1280-${theme}`);
    });
  }
});
