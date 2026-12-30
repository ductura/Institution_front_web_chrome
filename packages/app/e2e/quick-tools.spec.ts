// ED-31 (P2-1b): the context button follows the cursor, Prikaz sets the text size on the screen, and a phone
// keeps the bottom dock while writing (the old "Brzi alati" bar is gone). Invented assignment, invented server.
import { expect, test, type Page } from "./fixtures/test";
import { settle } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { allTools, clickBarTool } from "./fixtures/bar-tool";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c31";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d31";
const SCOPE = "d".repeat(64);
const TAG = "f".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function server(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o gradskim vrtovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
}

async function openEditor(page: Page) {
  await server(page);
  await page.goto(PATH);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  return editor;
}

test.describe("ED-31 on a wide screen", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("the context button turns a chapter into a subchapter", async ({ page }) => {
    const editor = await openEditor(page);
    const button = page.getByRole("button", { name: "Naslov ▾" });
    await expect(button).toHaveCount(0);
    await page.keyboard.type("Ogledno poglavlje");
    await page.keyboard.press("Control+Alt+2");
    await expect(editor.locator("h2", { hasText: "Ogledno poglavlje" })).toBeVisible();
    await button.click();
    await expect(page.getByRole("menuitem", { name: "✓ Poglavlje" })).toBeVisible();
    await page.getByRole("menuitem", { name: "Podnaslov" }).click();
    await expect(editor.locator("h3", { hasText: "Ogledno poglavlje" })).toBeVisible();
  });

  test("Prikaz makes the text on the screen larger, keeps it, and says export stays", async ({ page }) => {
    // The screen size is of the sheet in one piece; a paged sheet keeps the faculty's type (Daniel 7. 12.: pages on every width).
    await page.addInitScript(() => window.localStorage.setItem("ductura:editor:paged", "0"));
    await openEditor(page);
    const sheet = page.locator(".manuscript").first();
    const size = () => sheet.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    // The prototype scales continuous text with the writing area's content width (2.77cqw).
    const base = await sheet.evaluate((el) => {
      const area = el.closest("main")!;
      const style = getComputedStyle(area);
      const width = area.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      return Math.min(1.32 * rem, Math.max(1.09 * rem, width * 0.0277));
    });
    await expect.poll(size).toBeCloseTo(base, 1);
    // The sample steps the text size by 10 percent (app.js zoom:10).
    await clickBarTool(page, "view", /^Prikaz ›/u);
    await page.getByRole("menuitem", { name: "Veći tekst (100 %)" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-text-size", "110");
    await expect(page.getByText("Tekst na zaslonu: 110 %. Izvoz i ispis ostaju po pravilima fakulteta.")).toBeVisible();
    await expect.poll(size).toBeCloseTo(base * 1.1, 1);
    await page.reload();
    await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await expect(page.locator("html")).toHaveAttribute("data-text-size", "110");
    await expect.poll(size).toBeCloseTo(base * 1.1, 1);
    await clickBarTool(page, "view", /^Prikaz ›/u);
    await page.getByRole("menuitem", { name: "Manji tekst" }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-text-size", /.*/);
    await expect.poll(size).toBeCloseTo(base, 1);
  });

  test("no Brzi alati on a wide screen", async ({ page }) => {
    await openEditor(page);
    await expect(page.getByRole("toolbar", { name: "Brzi alati" })).toHaveCount(0);
  });
});

test.describe("ED-31 on a phone", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test("the dock stays while writing, no Brzi alati, and Navod, Komentar and Za provjeru are in the bar's Više", async ({ page }) => {
    const editor = await openEditor(page);
    // STUD-1: the package keeps its bottom dock while typing and has no quick bar; the tools are in the bar and its Više.
    await expect(page.getByRole("toolbar", { name: "Brzi alati" })).toHaveCount(0);
    await expect(page.locator("[data-student-dock]")).toBeVisible();
    const bar = page.getByRole("toolbar", { name: "Oblikovanje teksta" });

    await page.keyboard.type("Ogledna rečenica.");
    await bar.locator('[data-toolbar-action="undo"]').click();
    await expect(editor).not.toContainText("Ogledna rečenica.");
    await bar.locator('[data-toolbar-action="redo"]').click();
    await expect(editor).toContainText("Ogledna rečenica.");
    await expect(page.locator("[data-student-dock]")).toBeVisible();

    await bar.getByRole("button", { name: "Svi alati i naredbe", exact: true }).click();
    const more = (await allTools(page).list.getByRole("option").allInnerTexts()).map((n) => n.trim());
    for (const name of ["Navod", "Komentar", "Za provjeru"]) expect(more.some((n) => n.startsWith(name) || (name === "Komentar" && n.startsWith("Komentiraj"))), `${name} in Svi alati`).toBe(true);
  });
});

test.describe("Touch controls while writing a real student work", () => {
  test.use({ hasTouch: true, isMobile: true });
  for (const width of [320, 360, 390]) {
    test(`${width}: writing controls have separate touch areas with and without a selection`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      const editor = await openEditor(page);
      const dock = page.locator('[data-student-dock=""]');
      const dismiss = dock.getByRole("button", { name: "Spusti tipkovnicu" });
      await page.keyboard.insertText("Vrtovi uz rijeku");
      for (const selected of [false, true]) {
        if (selected) await page.keyboard.press("Shift+Home");
        const controls = dock.locator("button, select");
        await expect(controls).toHaveCount(selected ? 9 : 8);
        await expect(dismiss).toBeInViewport({ ratio: 0.99 });
        const boxes = await controls.evaluateAll(items => items.map(item => {
          const { left, right, width, height } = item.getBoundingClientRect();
          return { left, right, width, height };
        }));
        let edge = 0;
        for (const box of boxes) {
          expect(box.left).toBeGreaterThanOrEqual(edge - 0.1);
          expect(box.height).toBeGreaterThanOrEqual(44);
          expect(box.width).toBeGreaterThanOrEqual(34);
          edge = box.right;
        }
        expect(edge).toBeLessThanOrEqual(width + 0.1);
        expect((await dismiss.boundingBox())!.width).toBeGreaterThanOrEqual(44);
      }
      await dismiss.tap();
      await expect(editor).not.toBeFocused();
      await expect(editor).toContainText("Vrtovi uz rijeku");
    });
  }

  test("320: selected text keeps the mentor panel reachable alongside the question action", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.route("**/api/v1/comments/list", route => route.fulfill({ json: { comments: [] } }));
    const editor = await openEditor(page);
    const dock = page.locator('[data-student-dock=""]');
    await page.keyboard.type("Odabrani navod");
    await page.keyboard.press("Shift+Home");
    await expect(dock.getByRole("button", { name: "Pitanje mentoru" })).toBeInViewport();
    await expect(dock.getByRole("button", { name: "Spusti tipkovnicu" })).toBeInViewport();
    const mentor = dock.locator('[data-dock="mentor"]');
    await expect(mentor).toBeInViewport();
    await mentor.tap();
    await expect(page.locator('[data-student-dock="sheet"] [data-dock="mentor"]')).toHaveAttribute("aria-current", "true");
    await expect(editor).toContainText("Odabrani navod");
  });

  test("320: a folded citation and a mentor question use the current text selection", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.route("**/api/v1/comments/list", route => route.fulfill({ json: { comments: [] } }));
    const editor = await openEditor(page);
    const dock = page.locator('[data-student-dock=""]');
    await dock.getByRole("button", { name: "Umetni navod" }).tap();
    const citation = page.getByRole("dialog", { name: "Umetni navod" });
    await expect(citation).toContainText("Nema izvora");
    await expect(citation).toBeInViewport();
    await page.keyboard.press("Escape");
    await editor.focus();
    await page.keyboard.type("Pokusni ulomak");
    await page.keyboard.press("Shift+Home");
    await dock.getByRole("button", { name: "Pitanje mentoru" }).tap();
    const draft = page.getByRole("dialog", { name: "Novi komentar" });
    await expect(draft.getByRole("textbox", { name: "Tekst komentara" })).toBeVisible();
    await expect(draft).toContainText("Pokusni ulomak");
  });
  for (const width of [320, 390]) {
    test(`${width}: editing keys act on the manuscript and closing the keyboard restores navigation`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      const editor = await openEditor(page);
      const dock = page.locator('[data-student-dock=""]');
      const key = (name: string) => dock.getByRole("button", { name, exact: true });
      await expect(key("Spusti tipkovnicu")).toBeInViewport({ ratio: 0.99 });
      await expect(key("Poništi")).toBeInViewport({ ratio: 0.99 });
      await expect(dock.getByRole("button")).toHaveCount(7);
      await expect(dock.getByRole("combobox", { name: "Stil odlomka" })).toBeVisible();
      await key("Podebljano").tap();
      await expect(key("Podebljano")).toHaveAttribute("aria-pressed", "true");
      await expect(editor).toBeFocused();
      await page.keyboard.type("Pokus");
      await expect(editor.locator("strong, b").filter({ hasText: "Pokus" })).toBeVisible();
      await key("Poništi").tap();
      await expect(editor).not.toContainText("Pokus");
      await key("Spusti tipkovnicu").tap();
      await expect(editor).not.toBeFocused();
      await expect(dock.locator("[data-dock]")).toHaveCount(5);
      await dock.locator('[data-dock="write"]').tap();
      await expect(editor).toBeFocused();
      await key("Umetni").tap();
      // As in the sample work, Umetni opens its palette as a window.
      const insert = page.getByRole("dialog", { name: "Umetni", exact: true });
      await expect(insert).toBeInViewport({ ratio: 0.99 });
      await expect(insert.getByRole("button", { name: /^Navod/ })).toBeInViewport();
      await page.keyboard.press("Escape");
      await editor.focus();
      await key("Svi alati").tap();
      await expect(page.getByRole("dialog")).toBeVisible();
    });
  }
});

test.describe("Writing across the phone dock breakpoint", () => {
  test.use({ hasTouch: true, isMobile: true });
  for (const order of ["direct", "hide first", "rotate first", "dismiss"]) {
    test(`Galaxy S23 rotation: ${order}`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 649 });
      const editor = await openEditor(page);
      await page.keyboard.type("Vrtovi");
      await page.evaluate(() => {
        const view = visualViewport!;
        const height = (value: number) => {
          Object.defineProperty(view, "height", { configurable: true, value });
          view.dispatchEvent(new Event("resize"));
        };
        Object.defineProperty(navigator, "virtualKeyboard", { configurable: true, value: {
          show() {
            const field = document.activeElement!;
            if (field.getAttribute("virtualkeyboardpolicy") !== "manual") throw Error("automatic policy");
            field.setAttribute("data-show-count", String(Number(field.getAttribute("data-show-count")) + 1));
            height(150);
          },
        } });
        height(355);
      });
      await expect(page.locator("[data-writing-viewport]")).toHaveCount(1);
      const dismiss = order === "dismiss";
      if (order === "hide first" || order === "rotate first") {
        await page.evaluate(height => {
          Object.defineProperty(visualViewport!, "height", { configurable: true, value: height });
          visualViewport!.dispatchEvent(new Event("resize"));
        }, order === "hide first" ? 649 : 150);
        if (order === "hide first") await expect(page.locator("[data-writing-viewport]")).toHaveCount(0);
      }
      await page.setViewportSize({ width: 705, height: 280 });
      if (order === "rotate first") {
        await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        await expect(page.locator('[data-writing-viewport="short"]')).toHaveCount(1);
      }
      await page.evaluate(() => {
        Reflect.deleteProperty(visualViewport!, "height");
        visualViewport!.dispatchEvent(new Event("resize"));
      });
      if (dismiss) await editor.blur();
      else {
        await expect(editor).toHaveAttribute("data-show-count", "1");
        await expect(page.locator('[data-writing-viewport="short"]')).toHaveCount(1);
        await expect(editor).toBeFocused();
      }
      await page.waitForTimeout(950);
      expect(await editor.getAttribute("data-show-count")).toBe(dismiss ? null : "1");
      await expect(editor).not.toHaveAttribute("virtualkeyboardpolicy", "manual");
      await expect(editor).toContainText("Vrtovi");
    });
  }

  test("Android-sized screen: edit the end of a 15,000-word work across rotation", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    const editor = await openEditor(page);
    const paragraphs = Array.from({ length: 500 }, (_, i) =>
      [String(i + 1), ...Array(29).fill("vrtovi")].join(" "));
    await editor.evaluate((field, text) => {
      const data = new DataTransfer();
      data.setData("text/plain", text);
      field.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
    }, paragraphs.join("\n"));
    // The virtualised editor measures the pasted blocks asynchronously.
    // Wait for the actual last block and a stable scroll surface before typing.
    await page.keyboard.press("Control+End");
    await expect(editor).toContainText(paragraphs[499]!);
    await expect(editor).toBeFocused();
    await settle(page);
    await page.keyboard.press("Enter");
    await settle(page);
    const dock = page.locator('[data-student-dock=""]');
    const bold = dock.getByRole("button", { name: "Podebljano", exact: true });
    await bold.tap();
    await expect(editor).toBeFocused();
    const visibleHeight = (height: number) => page.evaluate(value => {
      Object.defineProperty(visualViewport!, "height", { configurable: true, value });
      visualViewport!.dispatchEvent(new Event("resize"));
    }, height);
    await page.keyboard.type("Zakljucak");
    const end = editor.locator("strong, b").filter({ hasText: "Zakljucak" });
    await expect(end).toBeInViewport({ ratio: 0.99 });
    await expect(page.locator("[data-writing-viewport]")).toHaveCount(0);
    await visibleHeight(456);
    await expect.poll(() => end.evaluate(el => el.getBoundingClientRect().bottom <= visualViewport!.height)).toBe(true);
    await page.setViewportSize({ width: 780, height: 360 });
    await visibleHeight(172);
    await expect(page.locator('[data-writing-viewport="short"]')).toHaveCount(1);
    const dismiss = page.getByRole("button", { name: "Spusti tipkovnicu" });
    await expect(editor).toBeFocused();
    await page.keyboard.type(" rada");
    await expect(end).toHaveText("Zakljucak rada");
    for (const target of [end, dismiss]) {
      await expect.poll(() => target.evaluate(node => {
        const rect = node.getBoundingClientRect();
        return rect.top >= 0 && rect.bottom <= visualViewport!.height + 1
          && node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
      })).toBe(true);
    }
    await dismiss.tap();
    await expect(editor).not.toBeFocused();
    await page.evaluate(() => {
      Reflect.deleteProperty(visualViewport!, "height");
      visualViewport!.dispatchEvent(new Event("resize"));
    });
    await page.setViewportSize({ width: 360, height: 780 });
    await expect(dock.locator("[data-dock]")).toHaveCount(5);
    await dock.locator('[data-dock="write"]').tap();
    await expect(editor).toBeFocused();
    await expect(end).toHaveText("Zakljucak rada");
    // Off-screen paragraphs can be placeholders. Copy the full selection
    // through the editor without sharing the system clipboard with other tests.
    await page.keyboard.press("Control+A");
    const copied = await editor.evaluate(field => {
      const data = new DataTransfer();
      field.dispatchEvent(new ClipboardEvent("copy", { bubbles: true, cancelable: true, clipboardData: data }));
      return data.getData("text/plain");
    });
    // Chromium can preserve a typed space as NBSP in contenteditable text.
    const lines = copied.replace(/\u00a0/g, " ").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    expect(lines.at(-1)).toBe("Zakljucak rada");
    expect(lines.slice(-501, -1)).toEqual(paragraphs);
  });

  test("the writing controls follow a keyboard that pans and shrinks only the visual viewport", async ({ browserName, page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const editor = await openEditor(page);
    const draft = "Urbani vrtovi";
    await page.keyboard.insertText(draft);
    const dismiss = page.getByRole("button", { name: "Spusti tipkovnicu" });
    const viewport = (height: number, offsetTop: number, scale = 1) =>
      page.evaluate(values => {
        const view = window.visualViewport!;
        for (const [key, value] of Object.entries(values)) Object.defineProperty(view, key, { configurable: true, value });
        view.dispatchEvent(new Event("resize"));
        view.dispatchEvent(new Event("scroll"));
      }, { height, offsetTop, scale });
    const reachable = async (top: number, bottom: number) => {
      await expect.poll(() => dismiss.evaluate((button, bounds) => {
        const rect = button.getBoundingClientRect();
        return rect.top >= bounds.top && rect.bottom <= bounds.bottom && rect.height >= 44 && rect.width >= 44
          && button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
      }, { top, bottom })).toBe(true);
      await expect(editor).toBeFocused();
      await expect(editor).toContainText(draft);
    };
    await viewport(476, 60);
    await reachable(60, 536);
    await viewport(476, 0);
    await reachable(0, 476);
    await viewport(350, 50, 1.5);
    await expect(page.locator("[data-writing-viewport]")).toHaveCount(0);
    await page.setViewportSize({ width: 844, height: 390 });
    await viewport(168, 92);
    await reachable(92, 260);
    await page.evaluate(async () => {
      for (let frame = 0; frame < 8; frame++) await new Promise(requestAnimationFrame);
    });
    // The final keyboard pan can arrive after the last resize/scroll event.
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport!, "offsetTop", { configurable: true, value: 133 });
    });
    await reachable(133, 301);
    await expect.poll(() => editor.evaluate((field, allowEmptyCaretRange) => {
      const selection = getSelection();
      if (!selection?.rangeCount || !selection.isCollapsed || !field.contains(selection.anchorNode)) return false;
      const range = selection.getRangeAt(0);
      let caret = range.getBoundingClientRect();
      const anchor = selection.anchorNode;
      if (allowEmptyCaretRange && !caret.height && anchor instanceof Element
        && selection.anchorOffset === anchor.childNodes.length && anchor.lastChild instanceof Text) {
        // WebKit can represent an end-of-paragraph caret as an element offset.
        // Measure the directly preceding glyph, never skip invisible whitespace.
        const text = anchor.lastChild;
        const finalCharacter = Array.from(text.data).at(-1);
        if (!finalCharacter || /\s/u.test(finalCharacter)) return false;
        const character = document.createRange();
        character.setStart(text, text.length - finalCharacter.length);
        character.setEnd(text, text.length);
        const boxes = Array.from(character.getClientRects());
        const glyph = boxes[0];
        if (boxes.length !== 1 || !glyph || glyph.height <= 0 || glyph.width <= 0) return false;
        caret = glyph;
      }
      const stage = field.closest("[data-work-scroll]")!.getBoundingClientRect();
      return caret.height > 0 && caret.top >= Math.max(133, stage.top) && caret.bottom <= Math.min(301, stage.bottom);
    }, browserName === "webkit")).toBe(true);
    // iPhone 15 after rotation: Safari also shrinks innerHeight (210 - 168 = 42).
    await page.evaluate(() => {
      Object.defineProperty(window, "innerHeight", { configurable: true, value: 210 });
      window.dispatchEvent(new Event("resize"));
      return new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    });
    await expect(page.locator('[data-writing-viewport="short"]')).toHaveCount(1);
    await reachable(133, 301);
    await dismiss.tap();
    await expect(editor).not.toBeFocused();
    await expect(page.locator("[data-writing-viewport]")).toHaveCount(0);
  });

  test("rotation keeps a single reachable keyboard action and the selected draft", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const editor = await openEditor(page);
    const draft = "Vrtovi uz rijeku";
    await page.keyboard.insertText(draft);
    await page.keyboard.press("Shift+Home");
    const dismiss = page.getByRole("button", { name: "Spusti tipkovnicu", exact: true });
    await expect(dismiss).toBeVisible();
    for (const width of [761, 844, 920]) {
      await page.setViewportSize({ width, height: 390 });
      await expect(editor).toBeFocused();
      await expect(dismiss).toHaveCount(1);
      await expect(dismiss).toBeInViewport({ ratio: .99 });
      await expect.poll(() => dismiss.evaluate(el => {
        const box = el.getBoundingClientRect();
        return Math.min(box.height, box.width);
      })).toBeGreaterThanOrEqual(44);
      await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe(draft);
    }
    await dismiss.tap();
    await expect(editor).not.toBeFocused();
    await expect(dismiss).toBeHidden();
    await expect(editor).toContainText(draft);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('[data-student-dock=""] [data-dock]')).toHaveCount(5);
  });
});

test.describe("Writing with a mouse in a short window", () => {
  test.use({ hasTouch: false, viewport: { width: 844, height: 390 } });
  test("the toolbar omits the touch keyboard action", async ({ page }) => {
    const editor = await openEditor(page);
    await expect(editor).toBeFocused();
    await expect(page.getByRole("button", { name: "Spusti tipkovnicu" })).toBeHidden();
  });
});
