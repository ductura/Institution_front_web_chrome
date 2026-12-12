// ED-PROTOTIP-USKLADI (1/2, raspored): the student's workspace in the prototype's measures
// (docs/prototip/editor/editor.css). With a fine pointer and the panels beside the sheet the controls
// are 32 px and the bars' word buttons have no frame; the text keeps its visible focus and on a phone
// every target stays 44 px. Invented assignment, invented server.
import { axe, hiddenFocus, setTheme } from "./a11y/check";

import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c52";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d42";
const SCOPE = "d".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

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
  await skipGuide(page);
  return editor;
}

const target = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--target").trim());

test.describe("ED-PROTOTIP-USKLADI izgled uređivača", () => {
  test("1280: 32 px controls, frameless bar words, the text's focus still visible", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const editor = await open(page);
    await expect(page.locator("html")).toHaveAttribute("data-editor-look", "");
    expect(await target(page)).toBe("32px");

    // ED-PROTO-JEDNAKO (H1): the top bar no longer has "Povijest"; the bar's words are the toolbar's, e.g. Prikaz.
    const view = page.locator('[data-editor-chrome] button[data-tool="view"]');
    await expect(view).toBeVisible();
    expect((await view.boundingBox())!.height).toBe(32);
    await expect(view).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");

    // The prototype draws no frame round the text (#ed:focus), but the app keeps a visible focus there (WCAG 2.4.7).
    await editor.focus();
    await page.keyboard.type("Izmišljena rečenica.");
    expect(await hiddenFocus(page)).toEqual([]);
  });

  test("1440: the tools are one row, as the prototype's #tools", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    const top = async (tool: string) => {
      const button = page.locator(`[data-editor-chrome] button[data-tool="${tool}"]`);
      await expect(button).toBeVisible();
      return (await button.boundingBox())!.y;
    };
    const first = await top("insert");
    for (const tool of ["export", "view", "commands"]) expect(Math.abs((await top(tool)) - first)).toBeLessThanOrEqual(8);
    // "Pregled ispisa" stays the first entry of "Izvezi ▾"; on the bar it is not repeated.
    await expect(page.locator("[data-editor-chrome] [data-print-open]")).toBeHidden();
  });

  for (const width of [1051, 1280, 1440]) {
    test(`${width}: editing tools start at the left and document actions reach the right edge`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page);
      const bar = page.locator("[data-student-tools]");
      const undo = bar.locator('button[data-toolbar-action="undo"]');
      const commands = bar.locator('button[data-tool="commands"]');
      await expect(undo).toBeVisible();
      await expect(commands).toBeVisible();
      // ED-DIZ (alatna traka, Daniel 9. 12.): "Pomoć" (a "?" icon) is shown in the document tools, before Naredbe.
      const help = bar.locator('[data-tool="help"] button[aria-haspopup]');
      await expect(help).toBeVisible();
      await expect(help).toHaveAccessibleName(/^Pomoć/);
      // ED-DIZ (alatna traka): the row's content box is the edge (it is centred, at most 1400 px wide).
      const row = await bar.evaluate((el) => {
        const b = el.getBoundingClientRect(), s = getComputedStyle(el);
        const start = parseFloat(s.borderLeftWidth) + parseFloat(s.paddingLeft), end = parseFloat(s.borderRightWidth) + parseFloat(s.paddingRight);
        return { x: b.x + start, width: b.width - start - end };
      });
      const first = (await undo.boundingBox())!;
      const last = (await commands.boundingBox())!;
      expect((await help.boundingBox())!.x).toBeLessThan(last.x);
      expect(Math.abs(first.x - row.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(row.x + row.width - last.x - last.width)).toBeLessThanOrEqual(3);
      expect(Math.abs(first.y + first.height / 2 - last.y - last.height / 2)).toBeLessThan(3);
      expect(await bar.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    });
  }

  test("1440: the tools are the prototype's icons, each keeps its name and tells it on hover", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    // ED-DIZ (alatna traka): from 1400 px Umetni also shows its word beside the icon.
    for (const [tool, name, text] of [["insert", /^Umetni/, "12.5px"], ["view", /^Prikaz/, "0px"], ["export", /^Izvezi/, "0px"], ["find", /^Traži/, "0px"], ["commands", /^Naredbe/, "0px"]] as const) {
      const button = page.locator(`[data-editor-chrome] button[data-tool="${tool}"]`);
      await expect(button).toBeVisible();
      await expect(button).toHaveAccessibleName(name);
      await expect(button).toHaveAttribute("title", name);
      expect(await button.evaluate((b) => {
        const icon = getComputedStyle(b, "::before");
        return { text: getComputedStyle(b).fontSize, icon: (icon.maskImage || icon.webkitMaskImage).startsWith("url(") };
      })).toEqual({ text, icon: true });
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
    // The template (L7) opens with its own chapters; only the one turned back here must be gone.
    await expect(editor.locator("h2", { hasText: "Izmišljeni naslov poglavlja" })).toHaveCount(0);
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
    // "Što sada" is the first thing in the column, a card with a neutral thin frame (no accent border), not inside Napredak.
    const card = rail.locator("[data-next-step]");
    await expect(card).toHaveCount(1);
    // The progress dash under the chapter rows is gone.
    await expect(rail.locator("[data-row-bar], [role=progressbar]")).toHaveCount(0);
    const cardBox = (await card.boundingBox())!;
    const outlineBox = (await rail.locator("nav .outline").boundingBox())!;
    expect(cardBox.y).toBeLessThan(outlineBox.y);

    // The structure rows are links on a soft ground, not framed 44 px boxes.
    const link = rail.locator(".outline__link").first();
    await expect(link).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
    expect((await link.boundingBox())!.height).toBeLessThan(44);

    // ED-PROTO-JEDNAKO (L6): the prototype's order: head, "Traži naslov", thesis, then the rows; no second list of contents (L1).
    const headY = (await rail.locator(".outline__head").boundingBox())!.y;
    const searchY = (await rail.getByRole("searchbox", { name: "Traži naslov u strukturi" }).boundingBox())!.y;
    const thesisY = (await rail.locator("[data-rail-thesis]").boundingBox())!.y;
    expect(headY).toBeLessThan(searchY);
    expect(searchY).toBeLessThan(thesisY);
    expect(thesisY).toBeLessThan((await rail.locator(".outline__item").first().boundingBox())!.y);
    await expect(rail.locator("[data-toc]")).toHaveCount(0);
    await expect(rail.locator("[data-rail-thesis] button")).toHaveText("+ Teza ili istraživačko pitanje");

    // ED-PROTO-JEDNAKO (L3): ≡ "Samo naslovi" and ⧉ "Kopiraj sadržaj rada" end the head as the prototype's `.mini`; ≡ is one switch.
    const only = rail.getByRole("button", { name: "Samo naslovi", exact: true });
    const copy = rail.getByRole("button", { name: "Stavi sadržaj rada u međuspremnik" });
    await expect(copy).toBeVisible();
    await expect(only).toHaveAttribute("aria-pressed", "false");
    await only.click();
    await expect(only).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("status").filter({ hasText: "Prikaz samo naslova" })).toBeVisible();
    await page.getByRole("button", { name: "Nastavi pisati" }).click();
    await expect(only).toHaveAttribute("aria-pressed", "false");

    // ED-PROTO-JEDNAKO (L4): "Traži naslov" filters the rows.
    await rail.getByRole("searchbox", { name: "Traži naslov u strukturi" }).fill("nepostojeći izraz");
    await expect(rail.locator(".outline__item")).toHaveCount(0);
    await rail.getByRole("searchbox", { name: "Traži naslov u strukturi" }).fill("Izmišljeni");
    await expect(rail.locator(".outline__item")).toHaveCount(1);
    await rail.getByRole("searchbox", { name: "Traži naslov u strukturi" }).fill("");

    // "…" on the chapter row puts the cursor there and opens "Više radnji" as a popover beside it (L2); Escape gives the focus back to it.
    const more = rail.getByRole("button", { name: /^Radnje za poglavlje: .*Izmišljeni naslov poglavlja/ });
    await expect(more).toBeVisible();
    await more.click();
    const menu = page.getByRole("dialog", { name: "Više radnji nad poglavljem" });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("button", { name: "Preimenuj" })).toBeVisible();
    // EDF-1 (L2): the chapter's state, ↑↓, purpose and note are in this menu. The state and ↑↓ are also under the
    // outline, as the prototype's `chOpts` (rail.js 85, 97); purpose and note are only in the menu.
    await expect(menu.getByLabel("Stanje poglavlja")).toBeVisible();
    for (const [direction, key] of [["gore", "ArrowUp"], ["dolje", "ArrowDown"]]) {
      const move = menu.getByRole("button", { name: `Premjesti poglavlje ${direction}` });
      await expect(move).toHaveAttribute("aria-keyshortcuts", `Alt+Shift+${key}`);
      await expect(move).toHaveCSS("width", "26px");
      await expect(move).toHaveCSS("height", "26px");
    }
    await expect(menu.getByLabel("Svrha poglavlja")).toBeVisible();
    await expect(menu.getByLabel("Bilješka uz poglavlje")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(rail.getByLabel("Svrha poglavlja")).toHaveCount(0);
    await expect(rail.getByRole("group", { name: "Stanje poglavlja" })).toHaveCount(1);
    await expect(menu).toHaveCount(0);
    await expect(more).toBeFocused();
    // From the keyboard the focus goes into the menu at once (its first action), not through the rest of the outline.
    await page.keyboard.press("Enter");
    await expect(menu).toBeVisible();
    await expect(menu.locator("button:not(:disabled)").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
  });
  test("1440: the top bar is the prototype's, in its order; no layout menu and Povijest rada is in Prikaz", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    // ED-DIZ (gornja traka, Daniel 9. 12.; the app, not the prototype, is the editor's source since 7. 12.): mark, then
    // Povijest, Prečaci and the sheet's colour as icon buttons named by their word, then Pisanje / Kako vidi nastavnik beside
    // Predaja rada.
    const header = page.locator("[data-editor-chrome] header");
    const names = await header.locator("a, button, summary").evaluateAll((all) => all
      // Drawn controls only.
      .filter((e) => e.checkVisibility({ visibilityProperty: true }))
      // The mark is drawn (DucturaMark, 7. 12.), so a control without text is read by its accessible name.
      .map((e) => (e.textContent ?? "").replace(/\s+/g, " ").trim() || (e.getAttribute("aria-label") ?? "")));
    const order = [/^Ductura/, /^Povijest$/, /^Prečaci$/, /^(Bijeli|Tamni) list$/, /^Pisanje/, /^Kako vidi nastavnik/, /^Predaja rada/];
    expect(names).toHaveLength(order.length);
    order.forEach((pattern, i) => expect(names[i]).toMatch(pattern));
    await expect(header.getByRole("button", { name: "Povijest", exact: true })).toHaveAttribute("title", "Povijest i usporedba");
    await expect(header.getByRole("button", { name: "Prečaci", exact: true })).toHaveAttribute("title", "Prečaci (Ctrl+/)");
    await expect(header.getByRole("button", { name: /^(Bijeli|Tamni) list$/ })).toHaveAttribute("title", "Prebaci boju lista");
    await expect(header.getByRole("link", { name: "Predaja rada" })).toBeVisible();

    // The prototype's header has no layout menu: its entries are in Prikaz (toolbar2.js 124), as "Procjena stranica u rubu".
    await page.locator('[data-editor-chrome] button[data-tool="view"]').click();
    await expect(page.getByRole("menuitem", { name: /Procjena stranica u rubu/ })).toBeVisible();
    await page.keyboard.press("Escape");

    // The prototype's Prikaz menu has "Povijest rada": it opens the same dialog as the bar's "Povijest".
    await page.locator('[data-editor-chrome] button[data-tool="view"]').click();
    await page.getByRole("menuitem", { name: "Povijest rada" }).click();
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Povijest i usporedba" })).toBeVisible();
    await page.keyboard.press("Escape");

    // ...and "Prečaci" (Ctrl+/) opens the shortcut list, "Tamni/Bijeli" is the sheet's colour.
    await page.locator('[data-editor-chrome] button[data-tool="view"]').click();
    await expect(page.getByRole("menuitem", { name: /Tamni|Bijeli/ }).first()).toBeVisible();
    await page.getByRole("menuitem", { name: /^Prečaci/ }).click();
    await expect(page.getByRole("dialog", { name: "Prečaci" })).toBeVisible();
  });

  test("1440: the bar's right side as the prototype's, with icons, names and the same actions", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const editor = await open(page);
    const tools = await page.locator("[data-editor-chrome] [data-tool]").evaluateAll((all) => all
      .filter((e) => e.getClientRects().length > 0 && !e.closest("[role=menu]"))
      .map((e) => e.getAttribute("data-tool") ?? ""));
    // toolbar2.js: Navod, Komentar, Za provjeru, then the menus; Traži, Prikaz, Izvezi and Fokus close the row.
    const order = ["cite", "comment", "hole", "marks", "insert", "convert", "find", "view", "export", "focus"];
    const at = order.map((id) => tools.indexOf(id));
    expect(at.every((i) => i >= 0), `missing in ${tools.join(",")}`).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);

    // Each is an icon with its word kept as the name and as the title; Traži starts the right group.
    const bar = page.locator("[data-editor-chrome]");
    for (const [id, name] of [["cite", "Navod"], ["comment", "Komentar"], ["hole", "Za provjeru"], ["focus", "Fokus"], ["find", "Traži"], ["view", "Prikaz"], ["export", "Izvezi"]] as const) {
      const button = bar.locator(`button[data-tool="${id}"]`).first();
      await expect(button).toBeVisible();
      await expect(button).toContainText(name);
      await expect(button).toHaveAttribute("title", new RegExp(name));
      const icon = await button.evaluate((b) => { const s = getComputedStyle(b, "::before"); return (s.maskImage || s.webkitMaskImage).slice(0, 40); });
      expect(icon, `the ${id} icon`).toMatch(/^url\(/);
    }
    const bounds = await Promise.all(order.map((id) =>
      bar.locator(`button[data-tool="${id}"]:visible`).first().evaluate((button) => {
        const { left, right, y, height } = button.getBoundingClientRect();
        return { left, right, center: y + height / 2 };
      })));
    const centers = bounds.map((box) => box.center);
    expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(3);
    expect(bounds.every((box, index) => index === 0 || box.left >= bounds[index - 1]!.right)).toBe(true);
    await expect(bar.locator("[data-tool-sep]:visible").first()).toBeVisible();

    // They still do what they did: Za provjeru leaves its mark, Komentar asks for a selection, Fokus hides the panels.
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
    const guide = page.getByRole("dialog", { name: "Prvi koraci" }).or(page.getByRole("region", { name: "Prvi koraci" }));
    await guide.waitFor({ state: "visible", timeout: 5_000 }).catch(() => undefined);
    if (await guide.isVisible()) {
      await guide.getByRole("heading").first().press("Escape");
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

  // ED-PROTOTIP-USKLADI (7, list): the sheet against editor.css `.sheet` (105), `#ed` (106-115), `.status` (76), the phone (300-319).
  async function closeGuide(page: Page) {
    const guide = page.getByRole("dialog", { name: "Prvi koraci" }).or(page.getByRole("region", { name: "Prvi koraci" }));
    await guide.waitFor({ state: "visible", timeout: 5_000 }).catch(() => undefined);
    if (await guide.isVisible()) {
      await guide.getByRole("heading").first().press("Escape");
      await expect(guide).toBeHidden();
    }
  }

  test("1920: the sheet is the prototype's paper, title, headings, paragraphs and status bar", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1000 });
    // The prototype opens paged (pages.js pgView true); its unpaged `.sheet` is what this measures, as "List podijeljen
    // na stranice" switched off (paged.ts KEY).
    await page.addInitScript(() => localStorage.setItem("ductura:editor:paged", "0"));
    const editor = await open(page);
    await closeGuide(page);
    const sheet = page.locator("main > .sheet");
    expect(await sheet.evaluate((s) => (s as HTMLElement).checkVisibility({ visibilityProperty: true }))).toBe(true);
    const paper = await sheet.evaluate((s) => {
      const c = getComputedStyle(s);
      // ED-TECNA-LJESTVICA: at 1920 the editor is zoomed, so the drawn width is read back in the sheet's own CSS px.
      const zoom = (document.body as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1;
      return { width: Math.round(s.getBoundingClientRect().width / zoom), pad: [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft], radius: c.borderTopLeftRadius, shadow: c.boxShadow, ground: c.backgroundColor, ink: c.color };
    });
    expect(paper.width).toBe(820);
    expect(paper.pad).toEqual(["56px", "50px", "48px", "50px"]);
    expect(paper.radius).not.toBe("0px");
    expect(paper.shadow).not.toBe("none");
    // The paper is the sheet's own colour (`--sheet`), the ink its own (`--ink`): never the page's.
    expect(paper.ground).toBe(await sheet.evaluate((s) => { const p = document.createElement("i"); p.style.background = "var(--sheet)"; s.appendChild(p); const v = getComputedStyle(p).backgroundColor; p.remove(); return v; }));

    // The title: `#ed h1`, 29 px, weight 500, line 1.15, 1em below.
    const title = await sheet.locator(":scope > h1").evaluate((h) => { const c = getComputedStyle(h); return { size: c.fontSize, weight: c.fontWeight, line: c.lineHeight, after: c.marginBottom, align: c.textAlign, track: c.letterSpacing }; });
    expect(title).toEqual({ size: "29px", weight: "500", line: "33.35px", after: "29px", align: "start", track: "-0.58px" });

    // The text and its blocks, drawn on the sheet and measured at once (the editor's own nodes are not touched).
    const probe = await editor.evaluate((pm) => {
      const make = (tag: string, attrs: Record<string, string> = {}) => {
        const e = document.createElement(tag);
        for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
        e.textContent = "Izmišljen tekst";
        pm.appendChild(e);
        return e;
      };
      const read = (e: HTMLElement) => { const c = getComputedStyle(e); return { size: c.fontSize, weight: c.fontWeight, style: c.fontStyle, line: c.lineHeight, top: c.marginTop, bottom: c.marginBottom, left: c.marginLeft, align: c.textAlign, drawn: e.checkVisibility({ visibilityProperty: true }) }; };
      const nodes = [make("p"), make("h2", { "data-chapter-number": "1" }), make("h3", { "data-chapter-number": "1.1" }), make("h1"),
        make("p", { "data-block": "bullet-item" }), make("p", { "data-block": "quote" })];
      // ED-TECNA-LJESTVICA: the text's 40vh floor is divided by the editor's zoom, so on screen it is still 40vh.
      const zoom = (document.body as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1;
      const out = { body: getComputedStyle(pm).fontSize + "/" + getComputedStyle(pm).lineHeight, min: Math.round(parseFloat(getComputedStyle(pm).minHeight) * zoom) + "px", p: read(nodes[0]!), h2: read(nodes[1]!), h3: read(nodes[2]!), h1: read(nodes[3]!), bullet: read(nodes[4]!), quote: read(nodes[5]!),
        number: getComputedStyle(nodes[1]!, "::before").fontStyle };
      for (const n of nodes) n.remove();
      return out;
    });
    expect(probe.body).toBe("16.5px/28.05px");
    expect(probe.min).toBe("400px");
    expect(probe.p).toMatchObject({ size: "16.5px", bottom: "14.85px", align: "justify", drawn: true });
    // `#ed h1` ("Naslov rada" in the text): 29 px, weight 500, upright, nothing above and 1em below.
    expect(probe.h1).toMatchObject({ size: "29px", weight: "500", style: "normal", line: "33.35px", top: "0px", bottom: "29px", drawn: true });
    // `#ed h2` ("Poglavlje"): 21 px, weight 600, upright, 1.7em above and .6em below.
    expect(probe.h2).toMatchObject({ size: "21px", weight: "600", style: "normal", line: "26.25px", top: "35.7px", bottom: "12.6px", drawn: true });
    // `#ed h3` ("Potpoglavlje"): 17.5 px, weight 600, italic, 1.3em above and .5em below.
    expect(probe.h3).toMatchObject({ size: "17.5px", weight: "600", style: "italic", top: "22.75px", bottom: "8.75px", drawn: true });
    expect(probe.number).toBe("normal");
    // The probe's item is the last of its list here, so it has the list's 0.9em below it.
    expect(probe.bullet).toMatchObject({ left: "21.45px", bottom: "14.85px" });
    expect(probe.quote).toMatchObject({ size: "15.5px", left: "24.8px", bottom: "13.95px" });

    // The status bar: `.status`, 30 px at least, 12 px, a hairline above, edge to edge; its content carries the 14 px of side padding.
    // ED-TECNA-LJESTVICA: under the editor's zoom the hairline is read back as one screen px.
    const bar = await page.locator("footer").first().evaluate((f) => { const row = f.parentElement!; const c = getComputedStyle(row); const own = getComputedStyle(f); const zoom = (document.body as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1; return { min: c.minHeight, height: row.getBoundingClientRect().height, side: [own.paddingLeft, own.paddingRight], rowSide: [c.paddingLeft, c.paddingRight], top: Math.round(parseFloat(c.borderTopWidth) * zoom) + "px", size: own.fontSize, gap: own.columnGap }; });
    expect(bar).toMatchObject({ min: "30px", side: ["14px", "14px"], rowSide: ["0px", "0px"], top: "1px", size: "12px", gap: "14px" });
    expect(bar.height).toBeGreaterThanOrEqual(30);

    // The text keeps a visible focus (the one deviation from the prototype, WCAG 2.4.7).
    await editor.focus();
    expect(await hiddenFocus(page)).toEqual([]);
  });

  test("390: the sheet is the prototype's phone page, flat and flush", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    // The sheet in one piece (Prikaz, "List podijeljen na stranice" off); the paged phone sheet is the next test.
    await page.addInitScript(() => window.localStorage.setItem("ductura:editor:paged", "0"));
    const editor = await open(page);
    await closeGuide(page);
    const sheet = page.locator("main > .sheet");
    expect(await sheet.evaluate((s) => (s as HTMLElement).checkVisibility({ visibilityProperty: true }))).toBe(true);
    const paper = await sheet.evaluate((s) => { const c = getComputedStyle(s); return { pad: [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft], radius: c.borderTopLeftRadius, shadow: c.boxShadow, width: s.getBoundingClientRect().width }; });
    expect(paper.pad).toEqual(["26px", "20px", "34px", "20px"]);
    expect(paper.radius).toBe("0px");
    expect(paper.shadow).toBe("none");
    expect(paper.width).toBeGreaterThanOrEqual(380);
    // The prototype's phone rule (editor.css 312, 25 px) is overridden by the later `#ed h1` (676, 29 px × tz), so it draws 29 px.
    expect(await sheet.locator(":scope > h1").evaluate((h) => getComputedStyle(h).fontSize)).toBe("29px");
    const para = await editor.evaluate((pm) => { const p = document.createElement("p"); p.textContent = "Izmišljen tekst"; pm.appendChild(p); const c = getComputedStyle(p); const r = { align: c.textAlign, hyphens: c.hyphens }; p.remove(); return r; });
    expect(para).toEqual({ align: "left", hyphens: "manual" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("390: with pages on, a phone reflows the text into the flat phone page; just above a phone the pages stay", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    const editor = await open(page);
    await closeGuide(page);
    // ED-STUD-MOBITEL-PRIJELOM (Daniel 11. 12.): at 640 px and below the pages give way to the text at a readable size,
    // as Word's reading view; the sheet is the same flat phone page as the sheet in one piece (the test above).
    const sheet = page.locator("main > .sheet");
    await expect(sheet).toHaveCount(1);
    await expect(page.locator("main > .sheet[data-paged]")).toHaveCount(0);
    const paper = await sheet.evaluate((s) => { const c = getComputedStyle(s); return { pad: [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft], radius: c.borderTopLeftRadius, shadow: c.boxShadow, width: s.getBoundingClientRect().width }; });
    expect(paper.pad).toEqual(["26px", "20px", "34px", "20px"]);
    expect(paper.radius).toBe("0px");
    expect(paper.shadow).toBe("none");
    expect(paper.width).toBeGreaterThanOrEqual(380);
    const size = await editor.evaluate((pm) => { const p = document.createElement("p"); p.textContent = "Izmišljen tekst"; pm.appendChild(p); const s = parseFloat(getComputedStyle(p).fontSize); p.remove(); return s; });
    expect(size).toBeGreaterThanOrEqual(16);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // Daniel 7. 12. still holds above a phone: a narrow window keeps the pages, smaller, with the faculty's margins.
    await page.setViewportSize({ width: 700, height: 900 });
    const paged = page.locator("main > .sheet[data-paged]");
    await expect(paged).toHaveCount(1);
    const pg = await paged.evaluate((s) => { const c = getComputedStyle(s); return { pad: [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft].map(parseFloat), radius: c.borderTopLeftRadius, width: s.clientWidth }; });
    // The default faculty margins, 2.5 cm all round, on an A4 page 21 cm wide.
    for (const pad of pg.pad) expect(pad).toBeCloseTo((pg.width / 21) * 2.5, 1);
    expect(pg.radius).toBe("2px");
  });

  // ED-PROTOTIP-USKLADI (8, detalji): the last details against editor.css `.ib` (57), `.rvar` (330), `.rhead` (332), `.racc` (348), `.rfoot` (350),
  // `.rptt` / `.rpback` (462) and the phone's drawers (286-298).
  const visible = (locator: ReturnType<Page["locator"]>) => locator.evaluate((e) => (e as HTMLElement).checkVisibility({ visibilityProperty: true }));
  const pseudo = (locator: ReturnType<Page["locator"]>, which: "::before" | "::after") => locator.evaluate((e, w) => {
    const s = getComputedStyle(e, w);
    return { content: s.content, mask: s.maskImage || s.webkitMaskImage };
  }, which);

  test("1200: the structure button is a masked panel icon and keeps its name and key", async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 900 });
    await open(page);
    await closeGuide(page);
    const button = page.locator('[data-editor-chrome] button[data-shell-icon="rail"]');
    expect(await visible(button)).toBe(true);
    await expect(button).toHaveAccessibleName("Struktura rada");
    await expect(button).toHaveAttribute("aria-keyshortcuts", /Control\+\\/);
    // The /rad fallback SVG stays in the markup; the prototype look does not draw it (its icon is the mask below).
    await expect(button.locator("svg")).toBeHidden();
    // ED-PANEL-PREKIDAC: the left drawer starts closed at 1200 px, so the icon is the closed left pane.
    await expect(button).toHaveAttribute("aria-expanded", "false");
    expect((await pseudo(button, "::before")).mask).toMatch(/^url\(.*panel-left-closed.*\)$/);
    const box = (await button.boundingBox())!;
    expect(box.width).toBeCloseTo(36, 0);
    expect(box.height).toBeCloseTo(36, 0);
  });

  test("1440: the rail's last details: way of listing, Struktura, accordion, foot", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const editor = await open(page);
    await closeGuide(page);
    await editor.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Izmišljeni naslov poglavlja");
    await page.getByRole("combobox", { name: "Stil odlomka" }).selectOption({ label: "Poglavlje" });
    const rail = page.locator('aside[aria-label="Struktura rada"]');

    const variant = rail.locator("[data-rail-variant]");
    await expect(variant).toHaveCSS("border-top-width", "1px");
    await expect(variant.locator("> span")).toHaveCSS("font-weight", "500");
    // ED-DIZ (panel): a quiet word button, not a link: no underline, weight 500, at the panel's 12 px.
    const customise = variant.getByRole("button", { name: /Prilagodi/u });
    await expect(customise).toHaveCSS("text-decoration-line", "none");
    await expect(customise).toHaveCSS("font-weight", "500");
    await expect(customise).toHaveCSS("font-size", "12px");

    const head = rail.locator(".outline__head > h2");
    await expect(head).toHaveText("Struktura");
    await expect(head).toHaveCSS("text-transform", "uppercase");
    await expect(head).toHaveCSS("font-size", "11.5px");

    const first = rail.locator("[data-rail-sections] > details > summary").first();
    expect(await visible(first)).toBe(true);
    await expect(first).toHaveCSS("justify-content", "space-between");
    expect((await pseudo(first, "::after")).content).toBe('"▸"');
    await first.click();
    expect((await pseudo(first, "::after")).content).toBe('"▾"');

    const foot = rail.locator("[data-rail-foot]");
    expect(await visible(foot)).toBe(true);
    await expect(foot).toHaveCSS("position", "sticky");
    await expect(foot).toHaveCSS("border-top-width", "1px");
  });

  test("390: the rail's drawer has no title bar, only the small close and the foot", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await open(page);
    await closeGuide(page);
    await page.locator('[data-editor-chrome] button[data-shell-icon="rail"]').click();
    const drawer = page.locator('dialog[data-drawer-side="left"]');
    await expect(drawer).toBeVisible();
    // The name stays for assistive technology, but nothing of the title bar is drawn.
    await expect(drawer).toHaveAccessibleName("Struktura rada");
    expect(await visible(drawer.locator("> :first-child > h2"))).toBe(true);
    expect((await drawer.locator("> :first-child > h2").boundingBox())!.width).toBeLessThanOrEqual(1);
    const close = drawer.getByRole("button", { name: "Zatvori" });
    expect((await close.boundingBox())!.width).toBeLessThanOrEqual(44);
    await expect(drawer.locator("> :first-child")).toHaveCSS("position", "absolute");
    const foot = drawer.locator("[data-rail-foot]");
    await expect(foot).toHaveCSS("position", "sticky");
    // The foot sits at the drawer's bottom edge.
    const d = (await drawer.boundingBox())!;
    const f = (await foot.boundingBox())!;
    expect(f.y + f.height).toBeCloseTo(d.y + d.height, -1);
    await close.click();
    await expect(drawer).toBeHidden();
  });

  test("390: the panel's drawer has the close at the start of the tabs and the foot at the bottom", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await open(page);
    await closeGuide(page);
    await page.getByRole("button", { name: "Bočni panel" }).click();
    const drawer = page.locator('dialog[data-drawer-side="right"]');
    await expect(drawer).toBeVisible();
    const close = drawer.getByRole("button", { name: "Zatvori" });
    const tabs = drawer.getByRole("tab");
    expect((await close.boundingBox())!.x).toBeLessThan((await tabs.first().boundingBox())!.x);
    expect((await close.boundingBox())!.width).toBeLessThanOrEqual(44);
    await expect(drawer.locator("> :first-child")).toHaveCSS("position", "absolute");
    const scroll = drawer.locator("[data-panel-scroll]");
    const s = (await scroll.boundingBox())!;
    const d = (await drawer.boundingBox())!;
    const footer = drawer.locator("[data-panel-footer]");
    if (await footer.count() > 0) {
      const f = (await footer.boundingBox())!;
      expect(f.y).toBeGreaterThanOrEqual(s.y + s.height - 1);
      expect(f.y + f.height).toBeCloseTo(d.y + d.height, -1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("1280: the sources' search shows its whole placeholder and shares one row with the buttons", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await open(page);
    const guide = page.getByRole("dialog", { name: "Prvi koraci" }).or(page.getByRole("region", { name: "Prvi koraci" }));
    await guide.waitFor({ state: "visible", timeout: 5_000 }).catch(() => undefined);
    if (await guide.isVisible()) {
      await guide.getByRole("heading").first().press("Escape");
      await expect(guide).toBeHidden();
    }
    await page.locator("[data-panel-scroll] [role=tablist]").getByRole("tab", { name: /^Izvori/u }).click();
    const search = page.getByRole("searchbox", { name: /^Traži među izvorima/u });
    await expect(search).toBeVisible();
    // EDF-4 (P4): the placeholder's width in the field's own font fits the field's text box.
    const fit = await search.evaluate((input: HTMLInputElement) => {
      const s = getComputedStyle(input);
      const ctx = document.createElement("canvas").getContext("2d")!;
      ctx.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      const box = input.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      return { text: Math.ceil(ctx.measureText(input.placeholder).width), box, placeholder: input.placeholder };
    });
    expect(fit.text).toBeLessThanOrEqual(fit.box);
    // ED-STUD-LIST-VELICINA: the narrow default panel (300 px) has no room for the prototype's "Traži među N izvora"
    // beside the buttons; the placeholder is "Traži izvore" and the count stays in the field's name.
    expect(fit.placeholder).toBe("Traži izvore");
    // P1: the buttons stay on the field's row.
    const row = page.locator("[data-panel-scroll]").getByRole("button", { name: "+ Izvor", exact: true });
    const [a, b] = [await search.boundingBox(), await row.boundingBox()];
    expect(Math.abs(a!.y + a!.height / 2 - (b!.y + b!.height / 2))).toBeLessThan(8);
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
