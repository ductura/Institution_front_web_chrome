// ED-PROTOTIP-USKLADI (1/2, raspored): the student's workspace in the prototype's measures
// (docs/prototip/editor/editor.css). With a fine pointer and the panels beside the sheet the controls
// are 32 px and the bars' word buttons have no frame; the text keeps its visible focus and on a phone
// every target stays 44 px. Invented assignment, invented server.
import { startWithEditorPanel } from "./open-editor-panel";
import { axe, hiddenFocus, setTheme } from "./a11y/check";

import { expect, test, type Page } from "./fixtures/test";
import { checkPhonePlan } from "./fixtures/phone-plan";
import { skipGuide } from "./fixtures/guide";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { jcs, prototipDokument } from "../test-fakes/viz-prototip";
import { generatedServer } from "./viz/server";
import { allTools, clickBarTool, pressTool } from "./fixtures/bar-tool";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c52";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d42";
const SCOPE = "d".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function open(page: Page, workState: "not_started" | "in_progress" = "in_progress") {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: { roles: ["student"], displayName: null, institution: { slug: "demo", displayName: "Ogledni fakultet" },
      journalScope: SCOPE, sessionTag: "e".repeat(64) },
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o gradskim vrtovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState }] },
  }));
  const newWork = workState === "not_started";
  if (newWork) {
    await page.route(`**/api/v1/assignments/${ID}/start`, (route) => {
      workState = "in_progress";
      return route.fulfill({ json: { workId: "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", rulesVersion: 3, language: "hr" } });
    });
  }
  await page.goto(PATH);
  if (newWork) await page.getByRole("button", { name: /^Započni rad/ }).click();
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

// ED-OGL-12: the style control is the sample's button named by the current style; it opens "Stil odlomka".
const styleButton = (page: Page) => page.locator('[data-editor-chrome] button[data-toolbar-action="block"]:visible').first();
async function setStyle(page: Page, name: "Tekst" | "Poglavlje") {
  await styleButton(page).click();
  const dialog = page.getByRole("dialog", { name: "Stil odlomka" });
  await dialog.getByRole("button", { name: new RegExp(`^${name}`, "u") }).click();
  await expect(dialog).toHaveCount(0);
}

// The faculty template (L7) seeds an empty sheet after the text has loaded (LocalDocument seedStartContent).
// On the CI runner Control+End did not always reach the end: the caret stayed at the start of the last chapter
// heading and the typed line became part of it. So the new line goes after the last heading, from the end of its line.
async function newLineAtEnd(page: Page, editor: Awaited<ReturnType<typeof open>>, text: string) {
  const last = editor.locator("h2").last();
  await expect(last).toBeVisible();
  await last.click();
  await expect(editor).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type(text);
}

const target = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--target").trim());

test.describe("ED-OGL-OSNOVA the editor look is in the first HTML", () => {
  test("the raw response of the editor page has data-editor-look on <html>, other pages do not", async ({ page }) => {
    const htmlTag = async (path: string) => {
      const response = await page.request.get(path);
      return /<html\b[^>]*>/i.exec(await response.text())?.[0] ?? "";
    };
    expect(await htmlTag(PATH)).toMatch(/\sdata-editor-look(=""|\s|>)/);
    expect(await htmlTag("/aplikacija/student")).not.toContain("data-editor-look");
  });
});

test.describe("ED-PROTOTIP-USKLADI izgled uređivača", () => {
  test("1280: 32 px controls, frameless bar words, the text's focus still visible", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const editor = await open(page);
    await expect(page.locator("html")).toHaveAttribute("data-editor-look", "");
    expect(await target(page)).toBe("32px");

    // ED-TRAKA-GORE: the bar's words are the editing group's, e.g. Navod (Prikaz may be in Više at this width).
    const cite = page.locator('[data-editor-chrome] button[data-tool="cite"]');
    await expect(cite).toBeVisible();
    expect((await cite.boundingBox())!.height).toBe(36);
    await expect(cite).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");

    // The prototype draws no frame round the text (#ed:focus), but the app keeps a visible focus there (WCAG 2.4.7).
    await editor.focus();
    await page.keyboard.type("Ogledna rečenica.");
    expect(await hiddenFocus(page)).toEqual([]);
  });

  test("the manuscript has no frame on focus, click or input and marks only keyboard entry", async ({ page }) => {
    const editor = await open(page);
    await editor.focus();
    await expect(editor).toHaveCSS("outline-style", "none");
    await expect(editor).toHaveCSS("box-shadow", "none");
    await page.keyboard.press("Shift+Tab");
    await expect(editor).not.toBeFocused();
    await page.keyboard.press("Tab");
    await expect(editor).toBeFocused();
    await expect(editor).not.toHaveCSS("box-shadow", "none");
    await expect(editor).toHaveCSS("outline-style", "none");
    await page.keyboard.type("Riječ");
    await expect(editor).toHaveCSS("box-shadow", "none");
    await editor.locator("p").first().click();
    await expect(editor).toBeFocused();
    await expect(editor).toHaveCSS("outline-style", "none");
    await expect(editor).toHaveCSS("box-shadow", "none");
  });

  // STUD-0 (Daniel 13. 12., the student package's frame; replaces ED-TRAKA-GORE's one bar with the tools in it): two
  // rows, each always one row at every width. The top bar (the mark, the title, Fokus, Predaja rada, the side toggles)
  // is one line of at most the package's 68 px; the student's tools are one line of their own above the sheet. Every
  // row tool that is not on the tools row is an item of Više; nothing overflows. At 1440 the editing group is whole and
  // in its order. Replaces the one-bar check (ED-TRAKA-GORE), itself the prototype's one-row and edge checks.
  for (const width of [320, 400, 640, 1050, 1051, 1250, 1280, 1440]) {
    test(`${width}: the top bar and the tools are one row each, the rest is in Više`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page);
      const chrome = page.locator("[data-editor-chrome]");
      const oneRow = (root: HTMLElement) => {
        const out: { name: string; left: number; right: number; center: number }[] = [];
        for (const el of root.querySelectorAll<HTMLElement>("button, select, a")) {
          const box = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          if (box.width === 0 || box.height === 0 || el.closest("[role=menu], [role=dialog], [popover]")
            || style.opacity === "0" || style.clipPath !== "none" || /^Preskoči/.test(el.textContent ?? "")) continue;
          out.push({ name: el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "", left: box.left, right: box.right, center: box.top + box.height / 2 });
        }
        return { boxes: out.sort((a, b) => a.left - b.left), height: root.getBoundingClientRect().height, top: root.getBoundingClientRect().top };
      };
      const tools = await page.locator("[data-above-sheet]").evaluate(oneRow);
      const toolCenters = tools.boxes.map((b) => b.center);
      expect(tools.boxes.length, `tools at ${width}`).toBeGreaterThanOrEqual(2);
      expect(Math.max(...toolCenters) - Math.min(...toolCenters), `tools one row at ${width}`).toBeLessThan(12);
      for (let i = 1; i < tools.boxes.length; i++) {
        expect(tools.boxes[i]!.left, `${tools.boxes[i]!.name} after ${tools.boxes[i - 1]!.name} at ${width}`).toBeGreaterThanOrEqual(tools.boxes[i - 1]!.right - 1);
      }
      expect(await page.locator("[data-above-sheet]").evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `tools cut off at ${width}`).toBe(true);
      // The bar and the side toggles beside it (its parent).
      const { boxes: shown, height } = await page.locator("header[data-one-bar]").evaluate((bar) => {
        const out: { name: string; left: number; right: number; center: number }[] = [];
        for (const el of (bar.parentElement ?? bar).querySelectorAll<HTMLElement>("button, select, a")) {
          const box = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          // Visible controls only: not folded, not a hidden helper (the skip link, clipped until focused), not a menu.
          if (box.width === 0 || box.height === 0 || el.closest("[role=menu], [role=dialog], [popover]")
            || style.opacity === "0" || style.clipPath !== "none" || /^Preskoči/.test(el.textContent ?? "")) continue;
          out.push({ name: el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "", left: box.left, right: box.right, center: box.top + box.height / 2 });
        }
        return { boxes: out.sort((a, b) => a.left - b.left), height: bar.getBoundingClientRect().height };
      });
      const centers = shown.map((b) => b.center);
      expect(shown.length).toBeGreaterThan(2);
      expect(tools.top, `tools under the bar at ${width}`).toBeGreaterThanOrEqual(height - 1);
      // The visible submit label stays short. The link still announces the pending item at every width.
      const submit = page.locator("header[data-one-bar] a[href$='/predaja']");
      await expect(submit).toHaveAccessibleName("Predaj rad: 1 stvar prije predaje");
      await expect(submit).toBeInViewport({ ratio: 0.99 });
      if (width > 760) await expect(page.getByRole("button", { name: "Provjera: 1 stvar prije predaje" })).toBeVisible();
      expect(Math.max(...centers) - Math.min(...centers), `one row at ${width}`).toBeLessThan(12);
      expect(height, `bar height at ${width}`).toBeLessThanOrEqual(68);
      // Side by side, none over another (a wrapped tool can share a centre line with the row and still overlap it).
      for (let i = 1; i < shown.length; i++) {
        expect(shown[i]!.left, `${shown[i]!.name} after ${shown[i - 1]!.name} at ${width}`).toBeGreaterThanOrEqual(shown[i - 1]!.right - 1);
      }
      if (width >= 1440) {
        const group = [
          chrome.locator('[data-toolbar-action="undo"]'), chrome.locator('[data-toolbar-action="redo"]'),
          chrome.locator('button[data-toolbar-action="block"]'), chrome.locator('[data-toolbar-action="bold"]'),
          chrome.locator('[data-toolbar-action="italic"]'),
          chrome.locator('[data-toolbar-action="bulletList"]'), chrome.locator('[data-toolbar-action="quote"]'), chrome.locator('button[data-tool="cite"]'),
          chrome.locator('button[data-tool="insert"]'), chrome.locator('button[data-tool="focus"]'),
        ];
        const boxes: { x: number; y: number; width: number; height: number }[] = [];
        for (const tool of group) {
          await expect(tool.first()).toBeVisible();
          boxes.push((await tool.first().boundingBox())!);
        }
        expect(boxes.every((b, i) => i === 0 || b.x >= boxes[i - 1]!.x + boxes[i - 1]!.width - 1)).toBe(true);
      }
      if (width <= 640) {
        // STUD-1 (package mobile.css): the style select reads "Tekst", Više comes before Fokus, and no status bar sits over the dock.
        // ED-OGL-12: the style control is the sample's button named by the current style, opening Stil odlomka.
        await expect(chrome.locator('button[data-toolbar-action="block"]:visible').first()).toHaveText(/^Tekst/u);
        const more = await chrome.getByRole("toolbar", { name: "Oblikovanje teksta" }).getByRole("button", { name: "Svi alati i naredbe", exact: true }).boundingBox();
        const focus = await chrome.locator('button[data-tool="focus"]:visible').first().boundingBox();
        expect(more!.x, `Više before Fokus at ${width}`).toBeLessThan(focus!.x);
        await expect(page.locator("[data-student-dock]")).toBeVisible();
      }
      // Nothing of the bar is cut off or scrolls.
      expect(await chrome.locator("header").first().evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

      // Every other row tool: on the bar, or its name is an item of Više.
      const hidden = await page.locator("[data-student-tools] > [data-tool], [data-student-tools] > [data-counters] > [data-tool]").evaluateAll((all) => all
        .filter((e) => e.hasAttribute("data-folded"))
        // Named as Više names them (ToolbarBehaviour moreItems): aria-label, a wrapper's title, else the text.
        .map((e) => (e.getAttribute("aria-label") ?? (e instanceof HTMLButtonElement ? null : e.getAttribute("title")) ?? e.textContent ?? "")
          .replace(/ ?▾$/, "").replace(/\s+/g, " ").trim()));
      if (hidden.length > 0) {
        await chrome.getByRole("toolbar", { name: "Oblikovanje teksta" }).getByRole("button", { name: "Svi alati i naredbe", exact: true }).click();
        // Svi alati lists every folded tool as an option, once and under the sample's name where it has one.
        const items = await allTools(page).list.getByRole("option").allInnerTexts();
        for (const name of hidden) {
          if (name === "Naredbe") {
            await expect(allTools(page).search).toBeVisible();
            continue;
          }
          const title = name === "Traži" ? "Pronađi" : name === "Izvezi" ? "Izvoz rada" : name === "Posebni znak" ? "Znakovi" : name;
          expect(items.some((item) => item.trim().startsWith(title)), `${name} in Svi alati`).toBe(true);
        }
        await page.keyboard.press("Escape");
      }
    });
  }

  test("1440: Umetni keeps its word and Navod its icon and name, Komentar stays in Više", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    // The fuller bar (footnote, table, special characters, alignment) leaves the word to Umetni only; a tool's name stays for readers and as its tip.
    for (const [tool, name, size] of [["insert", /^Umetni/, "13.5px"], ["cite", /^Navod/, "0px"]] as const) {
      const button = page.locator(`[data-editor-chrome] button[data-tool="${tool}"]`);
      await expect(button).toBeVisible();
      await expect(button).toHaveAccessibleName(name);
      await expect(button).toHaveAttribute("title", name);
      await expect(button).toContainText(name);
      expect(await button.evaluate((b) => {
        const icon = getComputedStyle(b, "::before");
        return { text: getComputedStyle(b).fontSize, icon: (icon.maskImage || icon.webkitMaskImage).startsWith("url(") };
      })).toEqual({ text: size, icon: true });
    }
    await page.getByRole("toolbar", { name: "Oblikovanje teksta" }).getByRole("button", { name: "Svi alati i naredbe", exact: true }).click();
    await expect(allTools(page).list.getByRole("option", { name: /^Komentar/ }).first()).toBeVisible();
  });
  test("1440: adding a chapter from the outline is one undoable edit", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const editor = await open(page);
    const rail = page.locator('aside[aria-label="Struktura rada"]');
    const name = "Ogledna analiza gradskih vrtova";
    const heading = editor.locator("h2", { hasText: name });
    const entry = rail.locator(".outline__link", { hasText: name });
    await rail.getByRole("button", { name: "Dodaj poglavlje", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Dodaj poglavlje" });
    await dialog.getByRole("textbox", { name: "Naslov" }).fill(name);
    await dialog.getByRole("button", { name: "Dodaj", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(heading).toHaveText(name);
    await expect(entry).toBeVisible();
    await editor.press("Control+z");
    await expect(heading).toHaveCount(0);
    await expect(entry).toHaveCount(0);
  });
  test("1440: block style is one control, the sample's button opening Stil odlomka", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const editor = await open(page);
    const style = styleButton(page);
    await expect(style).toBeVisible();
    // One control, not four buttons: no paragraph or heading button is left on the bar.
    await expect(page.getByRole("button", { name: "Poglavlje", exact: true })).toHaveCount(0);
    // A new paragraph at the end of the text.
    await newLineAtEnd(page, editor, "Ogledni naslov poglavlja");
    await expect(style).toHaveText(/^Tekst/u);
    await setStyle(page, "Poglavlje");
    await expect(editor.locator("h2", { hasText: "Ogledni naslov poglavlja" })).toBeVisible();
    await expect(style).toHaveText(/^Poglavlje/u);
    await setStyle(page, "Tekst");
    // The template (L7) opens with its own chapters; only the one turned back here must be gone.
    await expect(editor.locator("h2", { hasText: "Ogledni naslov poglavlja" })).toHaveCount(0);
  });
  test("1440: the left column as the prototype: next step on top, rows without frames, \"…\" opens the chapter menu", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const editor = await open(page);
    await newLineAtEnd(page, editor, "Ogledni naslov poglavlja");
    await setStyle(page, "Poglavlje");

    const rail = page.locator('aside[aria-label="Struktura rada"]');
    // STUD-2 (package `.leftRows`): "Sljedeći korak" is the row "Što sada" under the chapters, once, and opens to the card.
    const nextRow = rail.locator('details[data-rail-section="next"]');
    await expect(nextRow).toHaveCount(1);
    // STUD-2 (package rows): "Što sada" and the thesis sit in the row "Struktura rada", which opens to them.
    const structure = rail.locator('[data-rail-sections] > details[data-rail-group="structure"]');
    await expect(structure.locator("> summary")).toHaveText("Struktura rada");
    await structure.locator("> summary").click();
    await expect(nextRow.locator("> summary")).toHaveText("Što sada");
    const outlineBox = (await rail.locator("nav .outline").boundingBox())!;
    expect((await nextRow.boundingBox())!.y).toBeGreaterThan(outlineBox.y);
    await nextRow.locator("> summary").click();
    await expect(nextRow.locator("[data-next-step]")).toHaveCount(1);
    await expect(nextRow.locator("[data-next-step]")).toBeVisible();

    // The structure rows are links on a soft ground, not framed boxes; the package's rows are 42 px.
    const link = rail.locator(".outline__link").first();
    await expect(link).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
    expect((await link.boundingBox())!.height).toBeLessThan(44);

    // STUD-2: the order is head, the search (opened by the head's search icon), the rows, then the thesis among the rows below;
    // no second list of contents (L1).
    const search = rail.getByRole("searchbox", { name: "Traži naslov u strukturi" });
    await expect(search).toHaveCount(0);
    await rail.locator(".outline__head").getByRole("button", { name: "Traži naslov u strukturi" }).click();
    await expect(search).toBeFocused();
    const headY = (await rail.locator(".outline__head").boundingBox())!.y;
    const searchY = (await search.boundingBox())!.y;
    const firstRowY = (await rail.locator(".outline__item").first().boundingBox())!.y;
    const thesisY = (await rail.locator("[data-rail-sections] [data-rail-thesis]").boundingBox())!.y;
    expect(headY).toBeLessThan(searchY);
    expect(searchY).toBeLessThan(firstRowY);
    expect(firstRowY).toBeLessThan(thesisY);
    await expect(rail.locator("[data-toc]")).toHaveCount(0);
    await expect(rail.locator("[data-rail-thesis] button")).toHaveText("+ Teza ili istraživačko pitanje");

    // ED-PROTO-JEDNAKO (L3): ≡ "Samo naslovi" and ⧉ "Kopiraj sadržaj rada" end the head as the prototype's `.mini`; ≡ is one switch.
    const only = rail.getByRole("button", { name: "Samo naslovi", exact: true });
    const copy = rail.getByRole("button", { name: "Stavi sadržaj rada u međuspremnik" });
    await expect(copy).toBeVisible();
    // STUD-2 (package `.subhead`): at rest the head shows only its name; the tools come with the pointer over it.
    await page.mouse.move(720, 20);
    await expect(copy).toHaveCSS("opacity", "0");
    await rail.locator(".outline__head").hover();
    await expect(copy).toHaveCSS("opacity", "1");
    await expect(only).toHaveAttribute("aria-pressed", "false");
    await only.click();
    await expect(only).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("status").filter({ hasText: "Prikaz samo naslova" })).toBeVisible();
    await page.getByRole("button", { name: "Nastavi pisati" }).click();
    await expect(only).toHaveAttribute("aria-pressed", "false");

    // ED-PROTO-JEDNAKO (L4): "Traži naslov" filters the rows.
    await rail.getByRole("searchbox", { name: "Traži naslov u strukturi" }).fill("nepostojeći izraz");
    await expect(rail.locator(".outline__item")).toHaveCount(0);
    await rail.getByRole("searchbox", { name: "Traži naslov u strukturi" }).fill("Ogledni");
    await expect(rail.locator(".outline__item")).toHaveCount(1);
    await rail.getByRole("searchbox", { name: "Traži naslov u strukturi" }).fill("");

    // "…" on the chapter row puts the cursor there and opens "Više radnji" as a popover beside it (L2); Escape gives the focus back to it.
    const more = rail.getByRole("button", { name: /^Radnje za poglavlje: .*Ogledni naslov poglavlja/ });
    await expect(more).toBeVisible();
    await more.click();
    const menu = page.getByRole("dialog", { name: "Više radnji nad poglavljem" });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Preimenuj" })).toBeVisible();
    // EDF-1 (L2): the chapter's state, ↑↓, purpose and note are in this menu. The state and ↑↓ are also under the
    // outline, as the prototype's `chOpts` (rail.js 85, 97); purpose and note are only in the menu.
    await expect(menu.getByLabel("Stanje poglavlja")).toBeVisible();
    for (const [direction, key] of [["gore", "ArrowUp"], ["dolje", "ArrowDown"]]) {
      const move = menu.getByRole("button", { name: `Premjesti poglavlje ${direction}` });
      await expect(move).toHaveAttribute("aria-keyshortcuts", `Alt+Shift+${key}`);
      await expect(move).toHaveCSS("width", "28px");
      await expect(move).toHaveCSS("height", "28px");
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
  test("1440: the draft has Mentor for comments and no teacher preview in Prikaz", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    // ED-TRAKA-GORE (Daniel 12. 12.): the mark and the title on the left, Fokus and Predaja rada on the right; since
    // STUD-0 (13. 12.) the editing group is its own row above the sheet. Povijest, Prečaci, and the sheet's colour are in Prikaz.
    const header = page.locator("[data-editor-chrome] header").first();
    await expect(header).toHaveAttribute("data-one-bar", "");
    const names = await header.locator("a, button, summary").evaluateAll((all) => all
      .filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest("[data-student-tools]"))
      .map((e) => (e.textContent ?? "").replace(/\s+/g, " ").trim() || (e.getAttribute("aria-label") ?? "")));
    const ductura = names.findIndex((n) => /^Ductura/.test(n));
    const mentor = names.indexOf("Mentor");
    await expect(page.locator('[data-above-sheet] button[data-tool="focus"]')).toBeVisible();
    const predaja = names.findIndex((n) => /^Predaj rad/.test(n));
    expect(ductura, names.join(" | ")).toBeGreaterThanOrEqual(0);
    expect(mentor).toBeGreaterThan(ductura);
    expect(predaja).toBeGreaterThan(mentor);
    for (const gone of [/^Povijest$/, /^Prečaci$/, /^(Bijeli|Tamni) list$/, /^Kako vidi nastavnik$/]) {
      expect(names.some((n) => gone.test(n)), `${gone} in ${names.join(" | ")}`).toBe(false);
    }
    await expect(header.getByRole("link", { name: "Predaj rad" })).toBeVisible();

    await clickBarTool(page, "view", /^Prikaz ›/u);
    await expect(page.getByRole("menuitem", { name: /Procjena stranica u rubu/ })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Kako vidi nastavnik" })).toHaveCount(0);
    await expect(page.locator("header button[data-mentor-switch]").first()).toBeVisible();
    await page.keyboard.press("Escape");

    // ...and "Povijest rada" opens the history dialog.
    await clickBarTool(page, "view", /^Prikaz ›/u);
    await page.getByRole("menuitem", { name: "Povijest rada" }).click();
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Povijest rada" })).toBeVisible();
    await page.keyboard.press("Escape");

    // ...and "Prečaci" (Ctrl+/) opens the shortcut list, "Tamni/Bijeli" is the sheet's colour.
    await clickBarTool(page, "view", /^Prikaz ›/u);
    await expect(page.getByRole("menuitem", { name: /Tamni|Bijeli/ }).first()).toBeVisible();
    await page.getByRole("menuitem", { name: /^Prečaci/ }).click();
    await expect(page.getByRole("dialog", { name: "Prečaci" })).toBeVisible();
  });

  test("1440: Navod and Umetni in order; Za provjeru, Komentar and Fokus do what they did", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const editor = await open(page);
    const bar = page.locator("[data-editor-chrome]");
    const bounds = await Promise.all(["cite", "insert"].map((id) =>
      bar.locator(`button[data-tool="${id}"]:visible`).first().evaluate((button) => {
        const { left, right, y, height } = button.getBoundingClientRect();
        return { left, right, center: y + height / 2 };
      })));
    const centers = bounds.map((box) => box.center);
    expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(3);
    expect(bounds.every((box, index) => index === 0 || box.left >= bounds[index - 1]!.right)).toBe(true);
    await expect(bar.locator("[data-tool-sep]:visible").first()).toBeVisible();

    // Za provjeru (from the bar or Više) leaves its mark, Komentar asks for a selection, Fokus (on the bar or in Vise) hides the panels.
    await editor.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Rečenica za provjeru");
    await clickBarTool(page, "hole", /^Za provjeru/u);
    await expect(editor).toContainText("?");
    await clickBarTool(page, "comment", /^Komentar/u);
    await expect(page.getByText("Označite dio teksta unutar jednog odlomka.")).toBeVisible();
    await clickBarTool(page, "focus", /^Fokus\b/u);
    await expect(page.locator('[data-focus="true"]').first()).toBeAttached();
  });
  test("1440: the right panel's tabs are the prototype's, in its order, each opens its own content", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    // Mentor reads comments on first render, before any tab is switched.
    await page.route("**/api/v1/comments/list", (route) => route.fulfill({ json: { comments: [] } }));
    await startWithEditorPanel(page);
    await open(page);
    // The "Vodič" tour opens by itself with the first work and lies over the bar; Escape closes it
    // (editor-vodic.spec.ts), so the clicks below reach the tabs.
    const guide = page.locator('[role="dialog"][aria-labelledby="tour-title"]');
    await guide.waitFor({ state: "visible", timeout: 5_000 }).catch(() => undefined);
    if (await guide.isVisible()) {
      await page.keyboard.press("Escape");
      await expect(guide).toBeHidden();
    }
    // The student package puts Mentor first and uses icons above the labels.
    const list = page.locator("[data-panel-scroll] [role=tablist]");
    await expect(list).toBeVisible();
    const tabs = list.getByRole("tab");
    await expect(tabs).toHaveCount(5);
    const names = (await tabs.evaluateAll((all) => all.map((t) => (t.textContent ?? "").trim())));
    expect(names).toEqual(["Mentor", "Izvori", "Pregled", "Rad", "Pomoćnik"]);
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("[data-mentor-tab]")).toBeVisible();

    // The active tab has an accent underline drawn by its pseudo-element.
    const look = await tabs.evaluateAll((all) => all.map((t) => {
      const s = getComputedStyle(t);
      return { radius: s.borderTopLeftRadius, height: t.getBoundingClientRect().height, weight: s.fontWeight, line: getComputedStyle(t, "::after").height, open: t.getAttribute("aria-selected") };
    }));
    for (const t of look) {
      expect(t.radius).toBe("0px");
      expect(t.height).toBeGreaterThanOrEqual(42);
    }
    const shown = look.filter((t) => t.open === "true");
    expect(shown).toHaveLength(1);
    expect(Number(shown[0]!.weight)).toBeGreaterThanOrEqual(500);
    expect(shown[0]!.line).toBe("2px");

    // Each tab opens its own tabpanel, one at a time, and keeps its name.
    for (let i = 0; i < 5; i++) {
      await tabs.nth(i).click();
      await expect(tabs.nth(i)).toHaveAttribute("aria-selected", "true");
      const panel = page.locator(`[role=tabpanel][aria-labelledby="${await tabs.nth(i).getAttribute("id")}"]`);
      await expect(panel).toBeVisible();
      expect(await page.locator("[data-panel-scroll] [role=tabpanel]").evaluateAll((all) => all.filter((p) => (p as HTMLElement).checkVisibility({ visibilityProperty: true })).length)).toBe(1);
    }

    // Panel settings now live inside the Mentor menu; its window opens once the comments have been read.
    await tabs.first().click();
    await page.getByRole("button", { name: "Više o komentarima i mentoru" }).click();
    // Daniel 18. 12.: the "more" window of the sample holds the panel settings entry.
    const settings = page.getByRole("dialog").getByRole("button", { name: /Prilagodi desni panel/u });
    await expect(settings).toBeVisible();
    await expect(settings).toBeEnabled();
  });
  test("the dock lets a student read and return to the same draft without losing text", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const editor = await open(page);
    await closeGuide(page);
    await editor.focus();
    await page.keyboard.insertText("Bilješka o uzorku.");
    await expect(editor).toContainText("Bilješka o uzorku.");
    const more = page.locator("[data-above-sheet]").getByRole("button", { name: "Svi alati i naredbe", exact: true });
    const dock = page.locator('[data-student-dock=""]');
    for (const width of [390, 760]) {
      await page.setViewportSize({ width, height: 844 });
      await more.click();
      await pressTool(page, allTools(page).list.getByRole("option", { name: /^Čitanje\b/u }).first());
      await expect(page.locator(".editor-surface .ProseMirror").first()).toHaveAttribute("contenteditable", "false");
      // The way out is the dock's Piši, as in the sample; no second button takes a row of its own.
      await expect(page.getByRole("button", { name: "Zatvori čitanje" })).toBeHidden();
      await expect(dock.locator('[data-dock="write"]')).toBeVisible();
      await expect(dock.locator('[data-dock="write"]')).not.toHaveAttribute("aria-current", "true");
      await dock.locator('[data-dock="write"]').click();
      await expect(editor).toHaveAttribute("contenteditable", "true");
      await expect(editor).toContainText("Bilješka o uzorku.");
      await expect(more).toBeVisible();
    }
  });

  test("390: the targets stay 44 px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await open(page);
    expect(await target(page)).toBe("44px");
  });

  // ED-PROTOTIP-USKLADI (7, list): the sheet against editor.css `.sheet` (105), `#ed` (106-115), `.status` (76), the phone (300-319).
  async function closeGuide(page: Page) {
    const guide = page.locator('[role="dialog"][aria-labelledby="tour-title"]');
    await guide.waitFor({ state: "visible", timeout: 5_000 }).catch(() => undefined);
    if (await guide.isVisible()) {
      await page.keyboard.press("Escape");
      await expect(guide).toBeHidden();
    }
  }

  test("1920: the sheet is the prototype's paper, title, headings, paragraphs and status bar", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1000 });
    // Explicit continuous view, independent of stored preferences.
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
    const stageWidth = await sheet.evaluate((s) => {
      const stage = s.parentElement!;
      const c = getComputedStyle(stage);
      return stage.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight);
    });
    expect(paper.width).toBeCloseTo(Math.min(stageWidth, 824), 0);
    const edge = Math.max(46, Math.min(82, stageWidth * .0885));
    const [topPad, rightPad, bottomPad, leftPad] = paper.pad.map(parseFloat);
    expect([topPad, bottomPad]).toEqual([0, 110]);
    expect(rightPad).toBeCloseTo(edge, 0);
    expect(leftPad).toBeCloseTo(edge, 0);
    await expect(sheet.locator('svg[viewBox="0 0 405 165"]')).toHaveCount(0);
    expect(paper.radius).not.toBe("0px");
    expect(paper.shadow).not.toBe("none");
    // The paper is the sheet's own colour (`--sheet`), the ink its own (`--ink`): never the page's.
    expect(paper.ground).toBe(await sheet.evaluate((s) => { const p = document.createElement("i"); p.style.background = "var(--sheet)"; s.appendChild(p); const v = getComputedStyle(p).backgroundColor; p.remove(); return v; }));

    // The Ductura_Student title scales with its writing column and remains the page heading.
    const title = await sheet.locator(":scope > h1").evaluate((h) => { const c = getComputedStyle(h); return { size: c.fontSize, weight: c.fontWeight, line: c.lineHeight, after: c.marginBottom, align: c.textAlign, track: c.letterSpacing }; });
    const titlePx = Math.max(32, Math.min(48.8, stageWidth * .057));
    expect(title).toMatchObject({ weight: "500", align: "start" });
    expect(parseFloat(title.size)).toBeCloseTo(titlePx, 0);
    expect(parseFloat(title.line)).toBeCloseTo(titlePx * 1.105, 0);
    expect(parseFloat(title.after)).toBeCloseTo(stageWidth * .027, 0);
    expect(parseFloat(title.track)).toBeCloseTo(-titlePx * .042, 1);

    // The text and its blocks, drawn on the sheet and measured at once (the editor's own nodes are not touched).
    const probe = await editor.evaluate((pm) => {
      const make = (tag: string, attrs: Record<string, string> = {}) => {
        const e = document.createElement(tag);
        for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
        e.textContent = "Ogledni tekst";
        pm.appendChild(e);
        return e;
      };
      const read = (e: HTMLElement) => { const c = getComputedStyle(e); return { size: c.fontSize, weight: c.fontWeight, style: c.fontStyle, line: c.lineHeight, top: c.marginTop, bottom: c.marginBottom, left: c.marginLeft, align: c.textAlign, drawn: e.checkVisibility({ visibilityProperty: true }) }; };
      const nodes = [make("p"), make("h2", { "data-chapter-number": "1" }), make("h3", { "data-chapter-number": "1.1" }), make("h1"),
        make("p", { "data-block": "bullet-item" }), make("p", { "data-block": "quote" })];
      // Ductura_Student #writing uses 30vh before the app applies its accessibility zoom.
      const out = { body: getComputedStyle(pm).fontSize + "/" + getComputedStyle(pm).lineHeight, min: getComputedStyle(pm).minHeight, p: read(nodes[0]!), h2: read(nodes[1]!), h3: read(nodes[2]!), h1: read(nodes[3]!), bullet: read(nodes[4]!), quote: read(nodes[5]!),
        number: getComputedStyle(nodes[1]!, "::before").fontStyle };
      for (const n of nodes) n.remove();
      return out;
    });
    const px = Math.max(17.44, Math.min(21.12, stageWidth * .0277));
    const [size, leading] = probe.body.split("/").map(parseFloat);
    expect(size).toBeCloseTo(px, 0);
    expect(leading).toBeCloseTo(px * 1.67, 0);
    expect(probe.min).toBe("300px");
    expect(probe.p).toMatchObject({ align: "left", drawn: true });
    expect(parseFloat(probe.p.size)).toBeCloseTo(px, 0);
    expect(parseFloat(probe.p.bottom)).toBeCloseTo(px * 1.05, 0);
    // `#ed h1` ("Naslov rada" in the text): 29 px, weight 500, upright, nothing above and 1em below.
    expect(probe.h1).toMatchObject({ size: "29px", weight: "500", style: "normal", line: "33.35px", top: "0px", bottom: "29px", drawn: true });
    for (const [heading, factor] of [[probe.h2, 1.54], [probe.h3, 1.27]] as const) {
      expect(heading).toMatchObject({ weight: "520", style: "normal", drawn: true });
      expect(parseFloat(heading.size)).toBeCloseTo(px * factor, 0);
      expect(parseFloat(heading.line)).toBeCloseTo(px * factor * 1.25, 0);
      expect(parseFloat(heading.top)).toBeCloseTo(px * factor * 1.55, 0);
      expect(parseFloat(heading.bottom)).toBeCloseTo(px * factor * .72, 0);
    }
    expect(probe.number).toBe("normal");
    // The probe's item is the last of its list here, so it has the list's 0.9em below it.
    expect(parseFloat(probe.bullet.left)).toBeCloseTo(px * 1.3, 0);
    expect(parseFloat(probe.bullet.bottom)).toBeCloseTo(px * .9, 0);
    expect(probe.quote).toMatchObject({ size: "15.5px", left: "24.8px", bottom: "13.95px" });

    // The status bar: `.status`, 30 px at least, 12 px, a hairline above, edge to edge; its content starts where the paper does, as the sample's #bottom (no side padding).
    // ED-TECNA-LJESTVICA: under the editor's zoom the hairline is read back as one screen px.
    const bar = await page.locator("footer").first().evaluate((f) => { const row = f.parentElement!; const c = getComputedStyle(row); const own = getComputedStyle(f); const zoom = (document.body as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1; return { min: c.minHeight, height: row.getBoundingClientRect().height, side: [own.paddingLeft, own.paddingRight], rowSide: [c.paddingLeft, c.paddingRight], top: Math.round(parseFloat(c.borderTopWidth) * zoom) + "px", size: own.fontSize, gap: own.columnGap }; });
    // ED-OGL-1: the sample's #bottom keeps its parts 5 px apart (Layout.module.css, PackageBar.module.css).
    // UREDIVAC-CRNO (Daniel, 26 Dec 2026): on the one black ground a line stands above it, against the sample.
    // The approved sample's #stage gutter is 35.52px at 1920 (clamp 16px, 1.85vw, 38px).
    expect(bar).toMatchObject({ min: "43px", side: ["0px", "0px"], rowSide: ["35.52px", "35.52px"], top: "1px", size: "12.5px", gap: "5px" });
    expect(bar.height).toBeGreaterThanOrEqual(43);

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
    expect(paper.pad.slice(0, 3)).toEqual(["0px", "42px", "95px"]);
    expect(parseFloat(paper.pad[3]!)).toBeCloseTo(paper.width * .066, 0);
    expect(paper.radius).toBe("0px");
    expect(paper.shadow).toBe("none");
    expect(paper.width).toBeGreaterThanOrEqual(380);
    const headingSize = await sheet.locator(":scope > h1").evaluate((h) => parseFloat(getComputedStyle(h).fontSize));
    expect(headingSize).toBeCloseTo(paper.width * .075, 0);
    await expect(sheet.locator('svg[viewBox="0 0 405 165"]')).toHaveCount(0);
    const para = await editor.evaluate((pm) => { const p = document.createElement("p"); p.textContent = "Ogledni tekst"; pm.appendChild(p); const c = getComputedStyle(p); const r = { align: c.textAlign, hyphens: c.hyphens }; p.remove(); return r; });
    expect(para).toEqual({ align: "left", hyphens: "manual" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("390: with pages on, a phone reflows the text into the flat phone page; just above a phone the pages stay", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("ductura:editor:paged", "1"));
    await page.setViewportSize({ width: 390, height: 900 });
    const editor = await open(page);
    await closeGuide(page);
    // ED-STUD-MOBITEL-PRIJELOM (Daniel 11. 12.): at 640 px and below the pages give way to the text at a readable size,
    // as Word's reading view; the sheet is the same flat phone page as the sheet in one piece (the test above).
    const sheet = page.locator("main > .sheet");
    await expect(sheet).toHaveCount(1);
    await expect(page.locator("main > .sheet[data-paged]")).toHaveCount(0);
    const paper = await sheet.evaluate((s) => { const c = getComputedStyle(s); return { pad: [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft], radius: c.borderTopLeftRadius, shadow: c.boxShadow, width: s.getBoundingClientRect().width }; });
    expect(paper.pad.slice(0, 3)).toEqual(["0px", "42px", "95px"]);
    expect(parseFloat(paper.pad[3]!)).toBeCloseTo(paper.width * .066, 0);
    expect(paper.radius).toBe("0px");
    expect(paper.shadow).toBe("none");
    expect(paper.width).toBeGreaterThanOrEqual(380);
    const size = await editor.evaluate((pm) => { const p = document.createElement("p"); p.textContent = "Ogledni tekst"; pm.appendChild(p); const s = parseFloat(getComputedStyle(p).fontSize); p.remove(); return s; });
    expect(size).toBeGreaterThanOrEqual(16);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // Daniel 7. 12. still holds above a phone: a narrow window keeps the pages, smaller, with the faculty's margins.
    // The sample's phone breakpoint is 760 px (BREAKPOINTS.phone), so "just above" is 800.
    await page.setViewportSize({ width: 800, height: 900 });
    const paged = page.locator("main > .sheet[data-paged]");
    await expect(paged).toHaveCount(1);
    // After the stage fits the page, the A4 observer remeasures on the next layout pass.
    await expect.poll(() => paged.evaluate((s) => parseFloat(getComputedStyle(s).getPropertyValue("--pg-w")) === s.clientWidth)).toBe(true);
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
    await expect(button).toHaveAccessibleName("Prikaži ili sakrij sadržaj");
    await expect(button).toHaveAttribute("aria-keyshortcuts", /Control\+\\/);
    // The /rad fallback SVG stays in the markup; the prototype look does not draw it (its icon is the mask below).
    await expect(button.locator("svg:visible")).toHaveCount(0);
    // Above 1090 px the rail starts open. Its mask tracks both states.
    await expect(button).toHaveAttribute("aria-expanded", "true");
    expect((await pseudo(button, "::before")).mask).toContain("panel-left-open");
    await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "false");
    expect((await pseudo(button, "::before")).mask).toMatch(/^url\(.*panel-left-closed.*\)$/);
    const box = (await button.boundingBox())!;
    // The sample's `.toolbelt .ib`: 34 px wide, 36 px tall.
    expect(box.width).toBeCloseTo(34, 0);
    expect(box.height).toBeCloseTo(36, 0);
  });

  test("1440: the rail's last details: way of listing, Struktura, accordion, foot", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const editor = await open(page);
    await closeGuide(page);
    await newLineAtEnd(page, editor, "Ogledni naslov poglavlja");
    await setStyle(page, "Poglavlje");
    const rail = page.locator('aside[aria-label="Struktura rada"]');

    const variant = rail.locator("[data-rail-variant]");
    await expect(variant).toHaveCSS("border-top-width", "1px");
    // STUD-2 (package `.preferences`): one row "Prikaz"; ED-POB-69: it opens the one window of view modes itself.
    const view = variant.locator("details[data-rail-view] > summary");
    await expect(view).toHaveText("Prikaz");
    await view.click();
    const reading = page.getByRole("dialog", { name: "Prikaz i čitanje" });
    await expect(reading.getByLabel("Raspored lijevog stupca")).toBeVisible();
    await expect(reading.getByRole("button", { name: "Sadržaj i komentari" })).toBeVisible();
    await expect(variant.locator("[data-rail-view-menu]")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(reading).toBeHidden();

    const head = rail.locator(".outline__head > h2");
    await expect(head).toHaveText("Sadržaj rada");
    // FONTOVI: every section heading of both panels is written the same way; the package's rows have no line under them, so the bar is there only for screen readers.
    await expect(head).toHaveCSS("letter-spacing", "normal");
    await expect(rail.locator("[data-row-bar]").first()).toHaveCSS("height", "1px");
    await expect(rail.locator("[data-row-bar]").first()).toHaveCSS("clip-path", "inset(50%)");
    await expect(head).toHaveCSS("text-transform", "none");
    // FONTOVI: the section heading is --fs-ui at weight 600, and STUD-2's "Prikaz" is the package's 57 px row.
    await expect(head).toHaveCSS("font-size", "13.5px");
    await expect(head).toHaveCSS("font-weight", "600");
    await expect(variant).toHaveCSS("min-height", "57px");

    // STUD-2: the package's three rows have no ▸ and open to their parts; each part keeps its ▸ / ▾.
    const group = rail.locator("[data-rail-sections] > details[data-rail-group] > summary").first();
    expect((await pseudo(group, "::after")).content).toBe("none");
    await group.click();
    const first = rail.locator("[data-rail-sections] details[data-rail-section] > summary").first();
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
    // STUD-2: "Prikaz" closes the drawer at its bottom edge and the foot sits directly above it.
    const d = (await drawer.boundingBox())!;
    const f = (await foot.boundingBox())!;
    const v = (await drawer.locator("[data-rail-variant]").boundingBox())!;
    const dock = (await drawer.locator('[data-student-dock="sheet"]').boundingBox())!;
    expect(v.y + v.height).toBeCloseTo(dock.y, -1);
    expect(dock.y + dock.height).toBeCloseTo(d.y + d.height, -1);
    expect(f.y + f.height).toBeCloseTo(v.y, 0);
    await close.click();
    await expect(drawer).toBeHidden();
  });

  // E03: the outline works on a phone too, from the drawer to the chapter itself.
  test("390: a chapter chosen in the rail's drawer is where the reader lands", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const editor = await open(page);
    await closeGuide(page);
    const chapter = editor.locator("h2").last();
    const title = (await chapter.textContent())!.trim();
    await page.locator('[data-editor-chrome] button[data-shell-icon="rail"]').click();
    const drawer = page.locator('dialog[data-drawer-side="left"]');
    await drawer.locator(".outline__link", { hasText: title }).click();
    await expect(drawer).toBeHidden();
    await expect(chapter).toBeInViewport();
  });

  test.describe("Touch layout", () => {
    test.use({ hasTouch: true, isMobile: true });
    test("320: shared plan sends a response for a returned item", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      const createdAt = "2026-12-05T11:20:00.000Z";
      const id = "00000000-0000-4000-8000-00000000e401";
      const itemId = "00000000-0000-4000-8000-00000000e411";
      await page.route("**/api/v1/works/*/revision-plans", route => route.fulfill({ json: { plans: [
        { id, createdAt, revision: 1, items: [{ id: itemId, position: 1, text: "Dopuni uvod. " + "DugNazivIzvora".repeat(7), nodeId: null, steps: [
          { seq: 1, kind: "response", state: "kept", text: null, createdAt },
          { seq: 2, kind: "decision", state: "returned", text: "Navedi izvor.", createdAt },
        ] }] },
      ] } }));
      await page.route("**/revision-plans/*/items/*/steps", route => {
        expect(route.request().url()).toContain("/" + id + "/items/" + itemId + "/steps");
        expect(route.request().postDataJSON()).toEqual({ kind: "response", state: "revised", text: "Dodala sam izvor.", requestKey: expect.stringMatching(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/) as unknown });
        return route.fulfill({ status: 201, json: { seq: 3, kind: "response", state: "revised", text: "Dodala sam izvor.", createdAt } });
      });
      await open(page);
      await page.locator('[data-student-dock=""] [data-dock="mentor"]').tap();
      const sheet = page.locator('dialog[data-drawer-side="right"]');
      await sheet.locator("[data-row=plan]").tap();
      await page.getByRole("dialog", { name: "Plan dorade" }).getByRole("button", { name: /Otvori zajednički plan/ }).tap();
      const shared = sheet.getByRole("region", { name: "Zajednički plan" });
      await shared.getByText("Zajednički plan dorade").tap();
      await shared.locator("summary").tap();
      await expect(shared).toContainText("Navedi izvor.");
      await checkPhonePlan(page, shared, "Dodala sam izvor.");
      await page.reload();
      await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
      await skipGuide(page);
      await page.locator('[data-student-dock=""] [data-dock="mentor"]').tap();
      await sheet.locator("[data-row=plan]").tap();
      await page.getByRole("dialog", { name: "Plan dorade" }).getByRole("button", { name: /Otvori zajednički plan/ }).tap();
      await shared.getByText("Zajednički plan dorade").tap();
      await shared.locator("summary").tap();
      await expect(shared.getByRole("textbox")).toHaveValue("Dodala sam izvor.");
      const send = shared.getByText("Pošalji izmjenu na pregled");
      await send.scrollIntoViewIfNeeded();
      expect((await send.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await send.tap();
      await expect(shared.getByRole("button", { name: /1\s*Čeka pregled/ })).toBeVisible();
      await expect(shared).toContainText("0 od 1 riješeno");
      expect(await shared.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    });

    test("320: the mentor sheet keeps its selection and dock when the phone turns", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await open(page);
      await closeGuide(page);
      const tools = page.locator("[data-above-sheet]");
      await expect(tools.locator('[data-toolbar-action="redo"]:visible')).toHaveCount(0);
      await page.locator('[data-student-dock=""] [data-dock="mentor"]').tap();
      const sheet = page.locator('dialog[data-drawer-side="right"]');
      const dock = sheet.locator('[data-student-dock="sheet"]');
      await expect(dock.locator('[data-dock="mentor"]')).toHaveAttribute("aria-current", "true");
      await page.setViewportSize({ width: 568, height: 320 });
      await expect(dock.locator('[data-dock="mentor"]')).toHaveAttribute("aria-current", "true");
      await expect(dock).toBeInViewport({ ratio: 0.99 });
      await expect.poll(async () => (await sheet.boundingBox())?.height ?? 0).toBeGreaterThan(290);
      await page.screenshot({ path: "test-results/editor-roles/student-panel-568.jpg", quality: 90, animations: "disabled", caret: "hide" });
      const plan = sheet.locator("[data-row=plan]");
      await plan.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
      await expect(plan).toBeInViewport({ ratio: 0.99 });
      await expect.poll(() => plan.evaluate(node => {
        const r = node.getBoundingClientRect();
        return [r.top + 2, r.bottom - 2].every(y => node.contains(document.elementFromPoint(r.left + r.width / 2, y)));
      })).toBe(true);
      await plan.tap({ trial: true });
      await page.screenshot({ path: "test-results/editor-roles/plan-568.jpg", quality: 90, animations: "disabled", caret: "hide" });
      await dock.locator('[data-dock="write"]').tap();
      await expect(sheet).toBeHidden();
      await expect(tools.locator('[data-toolbar-action="redo"]').first()).toBeVisible();
    });
  });

  test("390: the panel's drawer has the close after the tabs and the foot at the bottom", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await open(page);
    await closeGuide(page);
    await page.locator('[data-student-dock=""] [data-dock="sources"]').click();
    const drawer = page.locator('dialog[data-drawer-side="right"]');
    await expect(drawer).toBeVisible();
    const close = drawer.getByRole("button", { name: "Zatvori" });
    const tabs = drawer.getByRole("tab");
    const last = (await tabs.last().boundingBox())!;
    expect((await close.boundingBox())!.x).toBeGreaterThanOrEqual(last.x + last.width - 1);
    expect((await close.boundingBox())!.width).toBeLessThanOrEqual(44);
    await expect(drawer.locator("> :first-child")).toHaveCSS("position", "absolute");
    const scroll = drawer.locator("[data-panel-scroll]");
    const s = (await scroll.boundingBox())!;
    const d = (await drawer.boundingBox())!;
    const footer = drawer.locator("[data-panel-footer]");
    if (await footer.count() > 0) {
      const f = (await footer.boundingBox())!;
      expect(f.y).toBeGreaterThanOrEqual(s.y + s.height - 1);
      // STUD-1: the student's dock stays under the foot in the sheet, so the foot ends where the dock starts.
      const dock = drawer.locator('[data-student-dock="sheet"]');
      const end = (await dock.count()) > 0 ? (await dock.boundingBox())!.y : d.y + d.height;
      expect(f.y + f.height).toBeCloseTo(end, -1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("1280: the sources' search shows its whole placeholder and shares one row with the buttons", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await startWithEditorPanel(page);
    await open(page);
    const guide = page.locator('[role="dialog"][aria-labelledby="tour-title"]');
    await guide.waitFor({ state: "visible", timeout: 5_000 }).catch(() => undefined);
    if (await guide.isVisible()) {
      await page.keyboard.press("Escape");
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
    // ED-OGL-5 (sample `sourcesPane`): the actions are a stack above the list, not buttons on the search row any more.
    const panel = page.locator("[data-panel-scroll]");
    await expect(panel.getByRole("button", { name: "Novi izvor", exact: true })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Uvezi izvore", exact: true })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Dodaj izvor", exact: true })).toBeVisible();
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

// Capture only the fake course above. No production session or real work.
test("student editor visual evidence", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // This is the packaged exercise, served by the application, with no course or real submission.
  const calls: string[] = [];
  const watch = (req: import("@playwright/test").Request) => {
    const path = new URL(req.url()).pathname;
    // The Next entry screen checks only the public availability of the platform.
    if (path.startsWith("/api/") && !(req.method() === "GET" && path === "/api/v1/app-state")) calls.push(req.method() + " " + path);
  };
  page.on("request", watch);
  await page.goto("/aplikacija/ogledni-rad");
  await expect(page.locator("#paperTitle")).toHaveText("Politička participacija mladih u digitalnom dobu", { timeout: 20_000 });
  await expect(page.locator("[data-ulaz]")).toHaveCount(0);
  await expect(page.locator("#writing h2")).toHaveCount(7);
  await expect(page.locator("#right [data-thread]")).toHaveCount(4);
  await expect(page.locator("#head .brand")).toHaveCSS("color", "rgb(246, 245, 240)");
  await expect(page.locator("#left .leftRows .row").first()).toHaveCSS("display", "flex");
  await expect(page.locator("#right .snippet").first()).toHaveCSS("border-left-width", "1px");
  for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(async () => { await document.fonts.ready; await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))); });
    await expect(page.locator("#head [data-act=submit]")).toBeInViewport({ ratio: 0.99 });
    await page.screenshot({ path: `test-results/student-editor-preview/diplomski-${width}.jpg`, quality: 95, animations: "disabled", caret: "hide" });
  }
  await page.locator('#dock [data-act="right:mentor"]').click();
  await expect(page.locator("#right [data-thread]").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('#head [data-act="mode:review"]').click();
  await expect(page.locator('#head [data-act="mode:review"]')).toHaveAttribute("aria-current", "page");
  await page.locator('#tools [data-act="right"]').click();
  await expect(page.locator('#head [data-act="mode:write"]')).toHaveAttribute("aria-current", "page");
  await page.locator('#tools [data-act="right"]').click();
  await expect(page.locator('#head [data-act="mode:review"]')).toHaveAttribute("aria-current", "page");
  await page.locator('[data-act="mode:read"]').first().click();
  await expect(page.locator("#writing")).toHaveAttribute("contenteditable", "false");
  await page.locator('[data-act="mode:write"]').first().click();
  await page.locator("#writing").focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Ogledna izmjena čćžšđ.");
  await expect(page.locator("#saveLabel")).toHaveText("Spremljeno");
  await page.reload();
  await expect(page.locator("[data-ulaz]")).toHaveCount(0);
  await expect(page.locator("#writing")).toContainText("Ogledna izmjena čćžšđ.");
  await page.locator("#bottom [data-act=export]").click();
  const download = page.waitForEvent("download");
  await page.locator("#modal [data-act=docx]").click();
  const doc = await download;
  expect(doc.suggestedFilename()).toMatch(/\.docx$/);
  expect(await doc.failure()).toBeNull();
  await page.locator("#left [data-act=history]").first().click();
  await expect(page.locator('#modal [data-act^="version:"]')).toHaveCount(3);
  await page.locator("#modal [data-act=compare]").click();
  await expect(page.locator("#diff")).not.toBeEmpty();
  await page.keyboard.press("Escape");
  await page.locator('#right [data-act="right:sources"]').click();
  await expect(page.locator("#right .source")).toHaveCount(2);
  await page.locator('#right [data-act="right:mentor"]').click();
  await page.locator('#right .cardFoot [data-act^="talk:"]').first().click();
  await page.locator("#reply").fill("Ogledni odgovor na pitanje.");
  await page.locator('#modal [data-act^="reply:"]').click();
  await expect(page.locator("#modal")).toContainText("Ogledni odgovor na pitanje.");
  await page.keyboard.press("Escape");
  await page.locator("#head [data-act=submit]").click();
  await expect(page.locator("#modal")).toContainText("Lokalna simulacija");
  page.off("request", watch);
  expect(calls).toEqual([]);
});

test("student workspace visual evidence and reading mode", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Use the full student fixture so the comments, reading and save views are exercised together.
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const result = server.answer("student", req.method(), new URL(req.url()).pathname);
    return result === "hang" ? undefined : route.fulfill(result);
  });
  await startWithEditorPanel(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await setTheme(page, "dark");
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Gradski vrtovi kao mjesta susreta");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Kako zajednički vrt mijenja život u susjedstvu? U radu uspoređujem dva vrta kroz razgovore sa stanovnicima, bilješke s terena i planove sadnje.");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Prvi je vrt nastao na zemljištu između dviju zgrada. Stanari su se okupljali subotom, dijelili sjeme i zajedno odlučivali gdje će posaditi voćke.");
  await expect(editor).toContainText("voćke");
  await page.locator("[data-panel-scroll] [role=tablist]").getByRole("tab", { name: /^Mentor/u }).click();
  await expect(page.locator("[data-mentor-tab]")).toBeVisible();
  await expect(page.locator("[data-row=plan]")).toHaveAccessibleName(/Plan dorade\s*2/);
  for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    if (width === 390) await expect(page.locator('[data-student-dock=""]')).toBeVisible();
    await page.evaluate(async () => { await document.fonts.ready; });
    // Resizing changes the sheet before the pagination pass updates its gaps.
    // Wait for that pass before positioning the page for either screenshot.
    await expect.poll(() => editor.evaluate((el) => {
      const sheet = el.closest("article");
      return sheet !== null && sheet.clientWidth > 0 &&
        sheet.style.getPropertyValue("--pg-w") === `${sheet.clientWidth}px`;
    })).toBe(true);
    await page.locator("main:has(> .sheet)").evaluate(el => el.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({ path: `test-results/student-editor-preview/naslov-${width}.jpg`, quality: 95, animations: "disabled", caret: "hide" });
    const paragraph = editor.getByText("Kako zajednički vrt", { exact: false }).last();
    await paragraph.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(paragraph).toBeInViewport();
    await page.screenshot({ path: `test-results/student-editor-preview/editor-${width}.jpg`, quality: 95, animations: "disabled", caret: "hide" });
    await expect(page.locator("header[data-one-bar]")).toBeInViewport({ ratio: 0.99 });
    await expect(page.locator("header[data-one-bar]").getByRole("link", { name: /^Predaj rad/ })).toBeInViewport({ ratio: 0.99 });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const modes = page.getByRole("navigation", { name: "Način rada" });
  await modes.getByRole("button", { name: "Čitanje" }).click();
  await expect(page.locator(".editor-surface .ProseMirror").first()).toHaveAttribute("contenteditable", "false");
  await modes.getByRole("button", { name: "Pisanje" }).click();
  await expect(editor).toHaveAttribute("contenteditable", "true");
  await expect(editor).toContainText("voćke");
});

for (const state of ["not_started", "in_progress"] as const) {
  test(`writing modes follow the visible panel and preserve the draft (${state})`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const editor = await open(page, state);
    const modes = page.getByRole("navigation", { name: "Način rada" });
    const current = modes.locator('[aria-current="page"]');
    await editor.focus();
    await page.keyboard.insertText("Moja bilješka.");
    await expect(editor).toContainText("Moja bilješka.");
    const draft = await editor.textContent();
    await modes.getByText("Čitanje").click();
    await expect(current).toHaveText("Čitanje");
    await expect(page.locator("main .ProseMirror").first()).toHaveAttribute("contenteditable", "false");
    await modes.getByText("Provjera").click();
    await expect(current).toHaveText("Provjera");
    await expect(page.locator("#right-tab-review")).toHaveAttribute("aria-selected", "true");
    await modes.getByText("Pisanje").click();
    await expect(current).toHaveText("Pisanje");
    await expect(page.locator("#right-tab-comments")).toHaveAttribute("aria-selected", "true");
    await expect(editor).toBeFocused();
    await page.locator("#right-tab-review").click();
    await expect(current).toHaveText("Provjera");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('[data-student-dock=""] [data-dock="check"]').click();
    const sheet = page.locator('[data-student-dock="sheet"]');
    await expect(sheet.locator('[data-dock="check"]')).toHaveAttribute("aria-current", "true");
    await sheet.locator('[data-dock="write"]').click();
    await expect(editor).toBeFocused();
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(current).toHaveText("Pisanje");
    await expect(page.locator("header[data-one-bar] [data-save]")).toBeInViewport();
    await expect(page.getByRole("link", { name: /^Predaj rad/ }).first()).toBeInViewport({ ratio: 0.99 });
    expect(await editor.textContent()).toBe(draft);
  });
}

test("writing leaves review when Mentor and Sources are hidden", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("ductura.editor.panel-layouts", JSON.stringify({
    right: { layout: "a", mobile: "same", hideGroups: ["comments", "sources"] },
  })));
  const editor = await open(page);
  const modes = page.getByRole("navigation", { name: "Način rada" });
  await modes.getByText("Provjera").click();
  await expect(page.locator("#right-tab-review")).toHaveAttribute("aria-selected", "true");
  await modes.getByText("Pisanje").click();
  await expect(modes.getByText("Pisanje")).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#right-tab-work")).toHaveAttribute("aria-selected", "true");
  await expect(editor).toBeFocused();
});

test.describe("Student revision item", () => {
  test.use({ hasTouch: true, isMobile: true });
  test("320: send a change to the original thread without resolving it", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const threadId = "00000000-0000-4000-8000-000000000001";
    const replyId = "00000000-0000-4000-8000-000000000002";
    const first = { threadId, commentId: threadId, position: 1, authorRole: "teacher", isOwn: false,
      body: "Dopuni zaključak o gradskim vrtovima.", anchor: null, state: "open",
      createdWindow: "2026-11-20T12:00:00.000Z", deletedWindow: null, revision: 1 };
    const sent: string[] = [];
    await page.route("**/api/v1/comments/list", route => route.fulfill({ json: { comments: sent.length ? [
      { ...first, state: "answered" },
      { ...first, state: "answered", commentId: replyId, authorRole: "student", isOwn: true, position: 2, body: sent[0] },
    ] : [first] } }));
    await page.route("**/api/v1/comments/reply", route => {
      const input = route.request().postDataJSON();
      expect(input.threadId).toBe(threadId);
      sent.push(input.body);
      return route.fulfill({ json: { id: replyId } });
    });
    const editor = await open(page);
    await editor.focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText("Uređeni vrt");
    await page.keyboard.press("Shift+Home");
    await page.locator('[data-student-dock=""] [data-dock="mentor"]').tap();
    const sheet = page.locator('dialog[data-drawer-side="right"]');
    await sheet.locator("[data-row=plan]").tap();
    await page.getByRole("dialog", { name: "Plan dorade" }).getByRole("button", { name: /Otvori zajednički plan/ }).tap();
    const plan = sheet.getByRole("region", { name: "Odgovori na komentare" });
    await plan.getByRole("button", { name: /Dopuni zaključak/ }).tap();
    await plan.getByRole("button", { name: "Dodaj označeni dio rada" }).tap();
    await expect(plan.getByText("„Uređeni vrt”")).toBeVisible();
    await plan.getByRole("textbox").fill("Dodala sam primjer.");
    const send = plan.getByRole("button", { name: "Pošalji na pregled" });
    await send.scrollIntoViewIfNeeded();

    expect((await send.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await send.tap();
    await expect(plan.getByText("Čeka pregled")).toBeVisible();
    expect(sent).toEqual(["Dorada za pregled\nDodala sam primjer.\n\n„Uređeni vrt”"]);
    expect(await plan.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });
});

for (const width of [390, 1440]) test("revision overview filters and opens returned work at " + width, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const result = server.answer("student", req.method(), new URL(req.url()).pathname);
    return result === "hang" ? undefined : route.fulfill(result);
  });
  const createdAt = "2026-12-05T11:20:00.000Z";
  const id = "00000000-0000-4000-8000-00000000e401";
  const response = { seq: 1, kind: "response", state: "revised", text: "Dodala sam podatke iz intervjua.", createdAt };
  const accepted = { seq: 2, kind: "decision", state: "accepted", text: null, createdAt };
  const items = ["Opiši uzorak istraživanja.", "Navedi izvor podataka.", "Usporedi dva gradska vrta."].map((text, i) => ({
    id: "00000000-0000-4000-8000-00000000e41" + i, position: i + 1, text, nodeId: null,
    steps: i === 0 ? [response, accepted] : i === 1 ?
      [response, { ...accepted, state: "returned", text: "Dodaj godinu i broj sudionika." }] : [response],
  }));
  await page.route("**/api/v1/works/*/revision-plans", route => route.fulfill({ json: { plans: [{ id, createdAt, revision: 3, items }] } }));
  await startWithEditorPanel(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  if (width < 600) await page.locator('[data-student-dock=""] [data-dock="mentor"]').click();
  await page.locator("[data-row=plan]:visible").first().click();
  await page.getByRole("dialog", { name: "Plan dorade" }).getByRole("button", { name: /Otvori zajednički plan/ }).click();
  const plan = page.getByRole("region", { name: "Zajednički plan" });
  await plan.getByText("Zajednički plan dorade").click();
  await plan.getByRole("button", { name: /1\s*Za doradu/ }).click();
  await expect(plan.locator("summary:visible")).toHaveCount(1);
  await plan.getByRole("button", { name: /Prikaži sve stavke/ }).click();
  await plan.getByRole("button", { name: /Nastavi doradu/ }).click();
  await expect(plan.getByText("Dodaj godinu i broj sudionika.")).toBeVisible();
  expect(await plan.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await plan.getByRole("button", { name: /1\s*Za doradu/ }).click();
  await plan.evaluate(el => el.scrollIntoView({ block: "start", behavior: "instant" }));
  await plan.getByRole("textbox").fill("Dodala sam godinu.");
  await plan.getByRole("button", { name: /1\s*Prihvaćeno/ }).click();
  await plan.getByRole("button", { name: /Prikaži sve stavke/ }).click();
  await expect(plan.getByRole("textbox")).toHaveValue("Dodala sam godinu.");
});

for (const width of [320, 390, 1440]) test("linked student instruction selects its original quote at " + width, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
  const server = generatedServer("prototip");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", route => {
    const req = route.request();
    const result = server.answer("student", req.method(), new URL(req.url()).pathname, req.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
  let reads = 0;
  await page.route("**/api/v1/works/*/versions/2", route => {
    reads++;
    return route.fulfill({ json: { revision: 2, document: jcs(prototipDokument()) } });
  });
  const createdAt = "2026-12-05T11:20:00.000Z";
  const threadId = "00000000-0000-4000-8000-00000000e421";
  const id = "00000000-0000-4000-8000-00000000e401";
  const quote = "jednostavna i jeftina praksa";
  const prefix = "Čitanje naglas u razredu često se opisuje kao ";
  const suffix = " koja djeci otvara svijet knjige.";
  await startWithEditorPanel(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  const passage = editor.locator("p[data-node-id]").filter({ hasText: quote });
  await expect(passage).toBeVisible();
  const nodeId = await passage.getAttribute("data-node-id");
  const anchor = { nodeId, quote, startHint: prefix.length, endHint: prefix.length + quote.length, prefix, suffix };
  const entry = { threadId, commentId: threadId, position: 1, authorRole: "teacher", isOwn: false,
    body: "Na kojem se istraživanju temelji ova tvrdnja?", anchor, state: "open", createdWindow: createdAt, deletedWindow: null, revision: 2 };
  await page.route("**/api/v1/comments/list", route => route.fulfill({ json: { comments: [
    { ...entry, threadId: id, commentId: id, body: "Drugi komentar uz isti odlomak." }, entry,
  ] } }));
  await page.route("**/api/v1/works/*/revision-plans", route => route.fulfill({ json: {
    linked: true, plans: [{ id, createdAt, revision: 3, items: [
      { id: "00000000-0000-4000-8000-00000000e411", threadId, position: 1, text: "Potkrijepi tvrdnju u uvodu.", nodeId, steps: [] },
    ] }],
  } }));
  if (width < 600) await page.locator('[data-student-dock=""] [data-dock="mentor"]').click();
  await page.locator("[data-row=plan]:visible").first().click();
  await page.getByRole("dialog", { name: "Plan dorade" }).getByRole("button", { name: /Otvori zajednički plan/ }).click();
  const plan = page.getByRole("region", { name: "Zajednički plan" });
  await plan.getByText("Zajednički plan dorade").click();
  await expect(plan.locator("summary")).toBeVisible();
  expect(reads).toBe(0);
  await plan.getByRole("button", { name: /Otvori sljedeću stavku/ }).click();
  await expect(plan.getByText("Tekst odlomka nije se promijenio.")).toBeVisible();
  await expect(plan.getByText(entry.body)).toBeVisible();
  await expect(plan).not.toContainText("Drugi komentar");
  await (width < 600 ? plan.locator("details") : plan).evaluate(el => el.scrollIntoView({ block: "start", behavior: "instant" }));
  expect(await plan.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await expect(plan.getByRole("button", { name: /Pronađi u radu/ })).toBeInViewport();
  await plan.getByRole("button", { name: /Pronađi u radu/ }).click();
  await expect(page.locator('dialog[data-drawer-side="right"]')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(quote);
  await expect(passage).toBeInViewport();
  await page.keyboard.insertText("pristupačna praksa");
  await expect(passage).toHaveCount(0);
  if (width < 600) {
    await page.locator('[data-student-dock=""] [data-dock="mentor"]').click();
    await page.locator("[data-row=plan]:visible").first().click();
    await page.getByRole("dialog", { name: "Plan dorade" }).getByRole("button", { name: /Otvori zajednički plan/ }).click();
    await plan.getByText("Zajednički plan dorade").click();
    await plan.getByRole("button", { name: /Otvori sljedeću stavku/ }).click();
  }
  await expect(plan.locator("del")).toContainText("jednostavna");
  await expect(plan.locator("ins")).toContainText("pristupačna");
  await (width < 600 ? plan.locator("details") : plan).evaluate(el => el.scrollIntoView({ block: "start", behavior: "instant" }));
  await plan.getByRole("button", { name: "Prikaži cijeli odlomak" }).click();
  await expect(plan.getByText("Usporedba cijelog odlomka")).toBeVisible();
  await plan.getByRole("button", { name: "Prikaži samo izmjenu" }).click();
  expect(await plan.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  if (width === 1440) {
    expect(reads).toBe(1);
    await plan.getByRole("button", { name: /Pronađi u radu/ }).click();
    await expect(plan.getByRole("status").filter({ hasText: "Navod se više ne može" })).toBeVisible();
    await expect(plan.getByRole("textbox")).toBeEditable();
  }
});
