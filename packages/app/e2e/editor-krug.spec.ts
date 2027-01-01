// ED-KRUG-01: the dot beside the pointer and the ring of tools it opens, on the student's sheet. Every value is invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { allTools, clickBarTool, openAllTools } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { startWithEditorPanel } from "./open-editor-panel";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const id = (n: number) => `00000000-0000-4000-8000-0000000008${String(n).padStart(2, "0")}`;
const plain = (text: string) => ({ type: "text", text, marks: [] as object[] });
const FIRST = "Gredica uz potok daje više od gredice na brijegu.";
const SECOND = "Razlika je najveća u lipnju, kad kiša izostane.";
const LONG = `${FIRST} ${SECOND} Zato se zalijevanje bilježi svaki dan, i to ujutro i navečer.`;
const SOURCE = { id: id(60), type: "book", authors: [{ kind: "person", family: "Ogledni", given: "Autor" }], year: 2020, title: "Ogledna knjiga", place: "Zagreb", publisher: "Ogledna naklada" };
const written = (...fields: object[]) => canonicalizeJcs({
  ...FIXTURE_V4,
  sources: [SOURCE],
  nodes: [
    { type: "heading", id: id(10), level: 1, children: [plain("Ogledni vrt")] },
    { type: "paragraph", id: id(11), children: [plain("Vrt je podijeljen u četiri gredice jednake površine, a svaka ima svoj raspored sadnje i svoju bilježnicu.")] },
    { type: "paragraph", id: id(12), children: [plain(LONG)] },
    { type: "paragraph", id: id(13), children: [plain("Mjerenja traju od travnja do rujna.")] },
    ...fields,
    ...Array.from({ length: 14 }, (_, i) => ({ type: "paragraph", id: id(20 + i), children: [plain(`Bilješka ${i + 1}. ${LONG}`)] })),
  ],
} as never);
/** What on the sheet has a cursor of its own: a table with its title and source, a formula, a block of code, a picture with its title, and a footnote. */
const FIELDS = [
  { type: "table", id: id(40), header: true, stripes: false, landscape: false, rows: [["Gredica", "Prinos"], ["Uz potok", "340"]], title: "Prinos po gredicama", source: "izrada autora" },
  { type: "formula", id: id(41), tex: "x^{2}" },
  { type: "codeBlock", id: id(42), language: "python", caption: "Zbroj", children: [plain("zbroj = 1 + 2")] },
  { type: "image", id: id(43), align: "center", landscape: false, widthPercent: 60, title: "Kompostište u dvorištu", source: "vlastiti crtež" },
  { type: "paragraph", id: id(44), children: [plain("Kompost se okreće svaki tjedan"), { type: "footnote", text: "Osim zimi." }, plain(" i zalijeva.")] },
];

/** ED-KRUG-02: an empty line of the work. */
const LINE = { type: "paragraph", id: id(45), children: [] };

async function openWork(page: Page, ...fields: object[]) {
  return openVersion(page, 4, ...fields);
}

async function openVersion(page: Page, version: 4 | 5, ...fields: object[]) {
  const jcs = canonicalizeJcs({ ...JSON.parse(written(...fields)), schemaVersion: version });
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    if (path.endsWith("/profile-tools")) return route.fulfill({ json: { tools: ["formula"] } });
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path.endsWith("/origin-segments") && request.method() === "GET") return route.fulfill({ json: { ...JSON.parse(response.body ?? "{}"), revision: null, segments: [] } });
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ headers: { "ductura-underline": "v4" }, json: {
      ...result, workKind: "text", workSchemaVersion: version, revisionZeroHash: version === 5 ? REVISION_ZERO_V5_SHA256 : REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  // The text stands under the cover page.
  const box = editor.locator("p").filter({ hasText: "Mjerenja traju" });
  await box.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(box).toBeInViewport();
  return editor;
}

const paragraph = (page: Page, text: string) => page.locator(".ProseMirror > p").filter({ hasText: text }).first();
const dot = (page: Page) => page.locator("[data-editor-ring] > button[data-on]");
const ring = (page: Page) => page.locator("[data-editor-ring] [role=menu]");
const part = (page: Page, name: string) => ring(page).locator(`[role^=menuitem][aria-label="${name}"]`);

/** The middle of the letters `text` on the screen. */
const spot = (page: Page, text: string) => page.locator('.ProseMirror[contenteditable="true"]').first().evaluate((el, wanted) => {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const at = node.textContent!.indexOf(wanted);
    if (at < 0) continue;
    const range = document.createRange();
    range.setStart(node, at);
    range.setEnd(node, at + wanted.length);
    const box = range.getClientRects()[0]!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }
  throw new Error(`no text ${wanted}`);
}, text);
const centre = async (page: Page) => {
  await expect(dot(page)).toBeVisible();
  return dot(page).evaluate((el) => { const box = el.getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; });
};
/** The dot stands beside the place, as in the prototype: down and to the right of the pointer. */
const beside = async (page: Page, at: { x: number; y: number }) => {
  await expect(async () => {
    const now = await centre(page);
    expect(now.x - at.x).toBeGreaterThan(8);
    expect(now.x - at.x).toBeLessThan(32);
    expect(now.y - at.y).toBeGreaterThan(8);
    expect(now.y - at.y).toBeLessThan(32);
  }).toPass({ timeout: 5_000 });
};
const drag = async (page: Page, from: { x: number; y: number }, to: { x: number; y: number }) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
};
const marked = (page: Page) => page.evaluate(() => getSelection()!.toString());
const openByDot = async (page: Page) => {
  const { x, y } = await centre(page);
  await page.mouse.click(x, y);
  await expect(ring(page)).toBeVisible();
};
const pointAt = async (page: Page, name: string) => {
  // Its word: the box of a wedge has its middle outside of the wedge.
  // Again until it holds: a ring that is still opening is smaller.
  await expect(async () => {
    const word = part(page, name).locator("text");
    const early = (await word.boundingBox())!;
    await page.waitForTimeout(50);
    const box = (await word.boundingBox())!;
    // While it grows out of the dot its words stand where the edge of the grown ring will be: a press there closes it.
    expect(Math.hypot(box.x - early.x, box.y - early.y)).toBeLessThan(1);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 3 });
    await expect(part(page, name)).toHaveAttribute("data-hot", "true", { timeout: 200 });
  }).toPass({ timeout: 5_000 });
};
const pick = async (page: Page, name: string) => {
  await pointAt(page, name);
  await page.mouse.down();
  await page.mouse.up();
};

const SHOTS = process.env.SNIMKE;

test.describe("on a computer", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("the dot stands where the mouse let go, down or up, and stays by that place when the sheet scrolls", async ({ page }) => {
    await openWork(page);
    const low = await spot(page, "bilježi svaki");
    const high = await spot(page, "podijeljen");
    await page.mouse.click(low.x, low.y);
    await beside(page, low);
    // The click only puts the caret.
    expect(await marked(page)).toBe("");

    await drag(page, low, high);
    expect((await marked(page)).length).toBeGreaterThan(40);
    await beside(page, high);
    await drag(page, high, low);
    await beside(page, low);

    const before = await centre(page);
    const text = await spot(page, "Mjerenja traju");
    await page.mouse.move(700, 600);
    await page.mouse.wheel(0, 120);
    await expect.poll(async () => (await spot(page, "Mjerenja traju")).y).toBeLessThan(text.y - 60);
    await expect(async () => {
      const [moved, now] = [text.y - (await spot(page, "Mjerenja traju")).y, await centre(page)];
      expect(Math.abs(before.y - now.y - moved)).toBeLessThan(3);
      expect(Math.abs(before.x - now.x)).toBeLessThan(3);
    }).toPass({ timeout: 5_000 });
  });

  test("a double and a triple click still mark the word and the paragraph", async ({ page }) => {
    await openWork(page);
    const at = await spot(page, "travnja");
    await page.mouse.dblclick(at.x, at.y);
    await expect.poll(async () => (await marked(page)).trim()).toBe("travnja");
    await beside(page, at);
    await page.mouse.click(at.x, at.y, { clickCount: 3 });
    await expect.poll(async () => (await marked(page)).trim()).toBe("Mjerenja traju od travnja do rujna.");
    await beside(page, at);
  });

  test("typing after a click writes at the caret, never over the sentence, and takes the dot away", async ({ page }) => {
    await openWork(page);
    const at = await spot(page, "travnja");
    await page.mouse.click(at.x, at.y);
    await centre(page);
    await page.keyboard.press("End");
    await page.keyboard.type(" Dalje.");
    await expect(paragraph(page, "Mjerenja")).toHaveText("Mjerenja traju od travnja do rujna. Dalje.");
    await expect(dot(page)).toHaveCount(0);
  });

  test("a tool is previewed without touching the text, chosen once and undone in one step", async ({ page }) => {
    const editor = await openWork(page);
    const line = paragraph(page, FIRST);
    const at = await spot(page, "potok");
    await page.mouse.click(at.x, at.y);
    await openByDot(page);
    await expect(ring(page).locator("[role^=menuitem]")).toHaveCount(6);
    await pointAt(page, "Kurziv");
    const drawn = line.locator('span[style*="italic"]');
    await expect(drawn).toHaveText(FIRST);
    await expect(line.locator("em, i")).toHaveCount(0);
    // Leaving the tool takes the preview back.
    const middle = (await ring(page).boundingBox())!;
    await page.mouse.move(middle.x + middle.width / 2, middle.y + middle.height / 2, { steps: 3 });
    await expect(drawn).toHaveCount(0);

    await pick(page, "Podebljano");
    await expect(line.locator("strong")).toHaveText(FIRST);
    await expect(ring(page)).toHaveCount(0);
    await expect(editor).toBeFocused();
    expect(await marked(page)).toBe("");
    await page.keyboard.press("Control+z");
    await expect(line.locator("strong")).toHaveCount(0);
    await expect(line).toHaveText(LONG);
    await page.keyboard.press("Control+Shift+z");
    await expect(line.locator("strong")).toHaveText(FIRST);
  });

  test("the second ring gives the colours, lists and headings, and a press with a pull chooses at once", async ({ page }) => {
    const editor = await openWork(page);
    const line = paragraph(page, FIRST);
    let at = await spot(page, "potok");
    await page.mouse.click(at.x, at.y);
    await openByDot(page);
    await pick(page, "Istakni");
    await expect(part(page, "Zeleno")).toBeVisible();
    await expect(ring(page).locator("[role^=menuitem]")).toHaveCount(5);
    await expect(part(page, "Bez boje")).toHaveAttribute("aria-checked", "true");
    await pick(page, "Zeleno");
    const mark = line.locator("mark");
    await expect(mark).toHaveText(FIRST);
    await expect(mark).toHaveCSS("background-color", "rgb(185, 226, 176)");
    await openByDot(page);
    await pick(page, "Istakni");
    await expect(part(page, "Zeleno")).toHaveAttribute("aria-checked", "true");
    await pick(page, "Bez boje");
    await expect(mark).toHaveCount(0);

    await openByDot(page);
    await pick(page, "Svi alati");
    await pick(page, "Naslov");
    await pick(page, "Naslov 2");
    await expect(editor.locator("h2").filter({ hasText: FIRST })).toHaveCount(1);
    await page.keyboard.press("Control+z");
    await expect(line).toHaveText(LONG);

    // Press the dot, pull towards the first tool and let go: one movement.
    at = await spot(page, "potok");
    await page.mouse.click(at.x, at.y);
    const from = await centre(page);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await expect(ring(page)).toBeVisible();
    await page.mouse.move(from.x, from.y - 60, { steps: 5 });
    await expect(part(page, "Podebljano")).toHaveAttribute("data-hot", "true");
    await page.mouse.up();
    await expect(line.locator("strong")).toHaveText(FIRST);
  });

  test("a right click opens the same ring; Shift+F10 keeps the menu with everything else", async ({ page }) => {
    await openWork(page);
    const at = await spot(page, "potok");
    await page.mouse.click(at.x, at.y, { button: "right" });
    await expect(part(page, "Podebljano")).toBeVisible();
    await expect(page.getByRole("menu", { name: "Izbornik teksta" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(ring(page)).toHaveCount(0);
    await page.keyboard.press("Shift+F10");
    await expect(page.getByRole("menu", { name: "Izbornik teksta" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Pretvori u…" })).toBeVisible();
  });

  test("the keyboard customises a text ring, keeps the full menu and restores the default after reopening", async ({ page }) => {
    const editor = await openWork(page);
    const range = () => editor.evaluate((el) => {
      const { state } = (el as unknown as { editor: import("@tiptap/core").Editor }).editor;
      const { anchor, head, from, to } = state.selection;
      return { anchor, head, text: state.doc.textBetween(from, to) };
    });
    const openFromText = async () => {
      const at = await spot(page, "Mjerenja");
      await page.mouse.click(at.x, at.y);
      await page.keyboard.press("Home");
      await page.keyboard.press("Control+Shift+ArrowRight");
      await centre(page);
      const selected = await range();
      expect(selected.text.trim()).toBe("Mjerenja");
      await page.keyboard.press("Tab");
      await expect(dot(page)).toBeFocused();
      await page.keyboard.press("Enter");
      return selected;
    };
    const settings = page.getByRole("dialog", { name: "Krug za tekst" });
    const fullList = async () => {
      await page.keyboard.press("ArrowLeft");
      await expect(part(page, "Svi alati")).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(part(page, "Podebljano")).toBeFocused();
    };
    const customise = async () => {
      await fullList();
      await page.keyboard.press("ArrowLeft");
      await expect(part(page, "Prilagodi")).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(settings).toBeVisible();
    };
    const initial = await openFromText();
    await expect(part(page, "Podebljano")).toBeFocused();
    // The full list has its own submenus. Escape returns to that list before the first ring.
    await fullList();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(part(page, "Naslov")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(part(page, "Naslov 2")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(ring(page)).toHaveAttribute("aria-label", "Svi alati");
    expect(await range()).toEqual(initial);
    await expect(part(page, "Podebljano")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(part(page, "Svi alati")).toBeVisible();
    expect(await range()).toEqual(initial);
    await expect(part(page, "Podebljano")).toBeFocused();
    await customise();
    const first = settings.getByRole("combobox", { name: "Mjesto 1" });
    await first.selectOption({ label: "Naslov" });
    await settings.getByRole("button", { name: "Spremi" }).click();
    await expect(settings).toBeHidden();

    await page.reload();
    await skipGuide(page);
    const line = paragraph(page, "Mjerenja traju");
    await line.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const reloaded = await openFromText();
    await expect(part(page, "Naslov")).toBeFocused();
    await expect(part(page, "Podebljano")).toHaveCount(0);
    await customise();
    await expect(first).toHaveValue("heading");
    await settings.getByRole("button", { name: "Vrati zadano" }).click();
    await expect(settings).toBeHidden();
    expect(await range()).toEqual(reloaded);
    const selected = await openFromText();
    await expect(part(page, "Podebljano")).toBeFocused();
    await customise();
    await first.selectOption({ label: "Naslov" });
    await page.keyboard.press("Escape");
    await expect(settings).toBeHidden();
    // Do not click the sheet or reselect the text after cancelling the draft.
    await expect(editor).toBeFocused();
    expect(await range()).toEqual(selected);
    await expect.poll(() => marked(page)).toBe(selected.text);
    await expect(line).toHaveText("Mjerenja traju od travnja do rujna.");
  });

  test("the keyboard alone: mark, Tab to the dot, the ring by arrows, and back to the text", async ({ page }) => {
    const editor = await openWork(page);
    const at = await spot(page, "Mjerenja");
    await page.mouse.click(at.x, at.y);
    await page.keyboard.press("Home");
    await expect(dot(page)).toHaveCount(0);
    await page.keyboard.press("Control+Shift+ArrowRight");
    await centre(page);
    await page.keyboard.press("Tab");
    await expect(dot(page)).toBeFocused();
    await expect(dot(page)).toHaveAttribute("aria-haspopup", "menu");
    await page.keyboard.press("Enter");
    await expect(part(page, "Podebljano")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(part(page, "Kurziv")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(paragraph(page, "Mjerenja").locator("em, i")).toHaveText(/^Mjerenja ?$/u);
    await expect(ring(page)).toHaveCount(0);
    await expect(editor).toBeFocused();
    expect((await marked(page)).trim()).toBe("Mjerenja");
  });

  test("a click in a title, a source, a formula, code, a caption or a footnote after one in the text gives no ring for the text", async ({ page }) => {
    const editor = await openWork(page, ...FIELDS);
    const text = await editor.locator(":scope > p").allInnerTexts();
    const places = {
      title: editor.getByText("Prinos po gredicama"), source: editor.getByText("izrada autora"),
      formula: editor.locator("[data-formula]"), code: editor.getByText("zbroj = 1 + 2"),
      caption: editor.getByText("Kompostište u dvorištu"), footnote: editor.locator("[data-footnote]"),
    };
    for (const [name, place] of Object.entries(places)) {
      const at = await spot(page, "travnja");
      await page.mouse.click(at.x, at.y);
      await centre(page);
      await place.first().click();
      // Longer than the dot of a click or of a selection takes to come.
      await page.waitForTimeout(700);
      await expect(dot(page), name).toHaveCount(0);
      await place.first().click({ button: "right" });
      await expect(ring(page), name).toHaveCount(0);
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
    }
    // Back in the text the dot is there again, for the text (the last places stand lower on the sheet).
    await paragraph(page, "Mjerenja traju").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const at = await spot(page, "travnja");
    await page.mouse.click(at.x, at.y);
    await openByDot(page);
    await pick(page, "Podebljano");
    await expect(editor.locator("strong")).toHaveText("Mjerenja traju od travnja do rujna.");
    expect(await editor.locator(":scope > p").allInnerTexts()).toEqual(text);
  });

  test("a tool chosen after the cursor went to a cell changes nothing", async ({ page }) => {
    const editor = await openWork(page, ...FIELDS);
    const at = await spot(page, "travnja");
    await page.mouse.click(at.x, at.y);
    await openByDot(page);
    const box = (await part(page, "Podebljano").locator("text").boundingBox())!;
    await editor.locator('[data-atom="table"]').getByText("340", { exact: true }).evaluate((el) => (el.closest("td") as HTMLElement).focus());
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(300);
    await expect(ring(page)).toHaveCount(0);
    await expect(editor.locator("strong")).toHaveCount(0);
  });

  for (const [name, title] of [["a table", "Tablica 1. Prinos po gredicama"], ["a block of code", "Ispis 1. Zbroj"], ["a picture", "Slika 1. Kompostište u dvorištu"]] as const) {
    // Give each command its own editor and timeout. Exercise both entry points
    // with and without a selection, then check the same command from the text.
    for (const command of ["Izreži", "Odloži"]) {
      test(`from the title of ${name} ${command} never takes the text left marked elsewhere, nor the block`, async ({ page }) => {
        const editor = await openWork(page, ...FIELDS);
        const before = await editor.locator(":scope > *").allInnerTexts();
        const field = editor.getByText(title).first();
        for (const marks of [true, false]) {
          for (const way of ["row", "keys"]) {
            const at = await spot(page, "travnja");
            if (marks) await page.mouse.dblclick(at.x, at.y); else await page.mouse.click(at.x, at.y);
            await field.click();
            await expect(editor).not.toBeFocused();
            if (way === "row") await openAllTools(page, command);
            else {
              await page.keyboard.press("Control+k");
              await allTools(page).search.fill(command);
            }
            const { list, dialog } = allTools(page);
            const option = list.getByRole("option", { name: new RegExp(`^${command}`, "u") }).first();
            await expect(option, `${command} ${way} ${marks}`).toHaveAttribute("aria-disabled", "true");
            if (way === "row") await expect(option).toContainText(/Prvo (?:kliknite u tekst rada|označite tekst)\./u);
            await option.click({ force: true });
            await page.keyboard.press("Enter");
            await page.keyboard.press("Escape");
            await expect(dialog).toBeHidden();
            expect(await editor.locator(":scope > *").allInnerTexts(), `${command} ${way} ${marks}`).toEqual(before);
          }
        }
        const at = await spot(page, "travnja");
        await page.mouse.dblclick(at.x, at.y);
        await openAllTools(page, command);
        await expect(allTools(page).list.getByRole("option", { name: new RegExp(`^${command}`, "u") }).first()).not.toHaveAttribute("aria-disabled", "true");
        await page.keyboard.press("Escape");
      });
    }
  }

  test("from the title of a block of code Uredi moves and deletes nothing elsewhere", async ({ page }) => {
    const editor = await openWork(page, ...FIELDS);
    const before = await editor.locator(":scope > *").allInnerTexts();
    for (const item of [/^Odloži/u, /^U fusnotu/u, /^Rečenica gore/u, /^Pomakni odlomak gore/u, /^Obriši odlomak/u]) {
      const at = await spot(page, "Razlika je najveća");
      // A sentence moves from a cursor, the rest from marked text.
      if (item.source.includes("Rečenica")) await page.mouse.click(at.x, at.y); else await page.mouse.dblclick(at.x, at.y);
      await editor.getByText("Ispis 1. Zbroj").click();
      await expect(editor).not.toBeFocused();
      await clickBarTool(page, "convert", /^Uredi/u);
      await page.getByRole("menuitem", { name: item }).click();
      await page.waitForTimeout(300);
      expect(await editor.locator(":scope > *").allInnerTexts(), item.source).toEqual(before);
    }
  });

  // A variant, its other version and a quote, each in one paragraph; then the cursor goes to a field with a cursor of its own.
  const CHOICES = [
    { type: "paragraph", id: id(45), variantGroup: id(49), children: [plain("Prva inačica o suši.")] },
    { type: "paragraph", id: id(46), variantGroup: id(49), children: [plain("Druga inačica o kiši.")] },
    { type: "quote", id: id(47), children: [plain("Voda pamti put.")] },
  ];
  const ELSEWHERE = [["the title of a block of code", (page: Page) => page.locator(".ProseMirror").getByText("Ispis 1. Zbroj").first()], ["a cell", (page: Page) => page.getByRole("gridcell", { name: "Uz potok" })]] as const;
  /** The editor has read the click: its selection is `text`, empty for a cursor in a paragraph with `inside`. */
  const chosen = (page: Page, text: string, inside: string) => expect.poll(() => page.locator('.ProseMirror[contenteditable="true"]').first().evaluate((el) => {
    const { state } = (el as unknown as { editor: { state: { doc: { textBetween(from: number, to: number): string }; selection: { from: number; to: number; $from: { parent: { textContent: string } } } } } }).editor;
    return [state.doc.textBetween(state.selection.from, state.selection.to), state.selection.$from.parent.textContent];
  })).toEqual([text, expect.stringContaining(inside)]);

  /** The reason in red, new for this command: the message stays until it is closed, and an old one would hide a missing one. */
  const refused = async (page: Page, what: string) => {
    const reason = page.getByRole("region", { name: "Obavijesti" }).getByRole("alert").locator(":scope > *").filter({ hasText: "Prvo kliknite u tekst rada." });
    await expect(reason, what).toHaveCount(1);
    await reason.getByRole("button", { name: "Zatvori" }).click();
    await expect(reason, what).toHaveCount(0);
  };
  /** The button for the place of the cursor ("Navod ▾"), and one of its items. */
  const chooseHere = async (page: Page, button: string, item: string) => {
    await page.locator("[data-editor-chrome]").getByRole("button", { name: `${button} ▾`, exact: true }).click();
    await page.getByRole("menuitem", { name: item, exact: true }).click();
  };
  const CITED = [
    { type: "heading", id: id(50), level: 2, children: [plain("Zalijevanje gredica")] },
    { type: "paragraph", id: id(51), children: [plain("Suša je kratka "), { type: "citation", sourceId: SOURCE.id }] },
  ];

  for (const [name, field] of ELSEWHERE) {
    test(`from ${name} the button of the place removes no citation and no picture left in the text`, async ({ page }) => {
      test.slow();
      const editor = await openWork(page, ...CITED, ...FIELDS);
      const kinds = () => editor.evaluate((el) => {
        const found: string[] = [];
        (el as unknown as { editor: { state: { doc: { descendants(each: (node: { type: { name: string } }) => void): void } } } }).editor.state.doc.descendants((node) => { found.push(node.type.name); });
        return found;
      });
      const before = await kinds();
      const picture = editor.locator("[data-image-status]").first();
      for (const [button, item, kind, go] of [
        ["Navod", "Ukloni navod", "citation", async () => { await editor.getByText("Suša je kratka").click(); await page.keyboard.press("End"); }],
        ["Slika", "Ukloni", "image", async () => { await picture.click({ timeout: 9000 }); await expect(page.locator("[data-editor-chrome]").getByRole("button", { name: "Slika ▾", exact: true })).toBeVisible(); }],
      ] as const) {
        await go();
        await field(page).click();
        await chooseHere(page, button, item);
        await refused(page, item);
        expect(await kinds(), item).toEqual(before);
        // From the text, or with the picture picked, the same item works.
        await go();
        await chooseHere(page, button, item);
        await expect.poll(kinds, { message: item }).not.toContain(kind);
        await editor.press("Control+z");
        await expect.poll(kinds, { message: item }).toEqual(before);
      }
    });

    test(`from ${name} Uredi keeps the other version and the quote`, async ({ page }) => {
      test.slow();
      const editor = await openWork(page, ...CHOICES, ...FIELDS);
      const before = await editor.locator(":scope > *").allInnerTexts();
      for (const [text, item] of [["Prva inačica", /^Zadrži samo ovu inačicu/u], ["Voda pamti", /^Blok-citat u odlomak/u]] as const) {
        const choose = async () => {
          await clickBarTool(page, "convert", /^Uredi/u);
          await page.getByRole("menuitem", { name: item }).click();
        };
        await editor.getByText(text).click();
        await chosen(page, "", text);
        await field(page).click();
        await choose();
        await refused(page, text);
        expect(await editor.locator(":scope > *").allInnerTexts(), text).toEqual(before);
        // From the text the same item works.
        await editor.getByText(text).click();
        await chosen(page, "", text);
        await choose();
        await expect.poll(() => editor.locator(":scope > *").allInnerTexts(), { message: text }).not.toEqual(before);
        await editor.press("Control+z");
        await expect.poll(() => editor.locator(":scope > *").allInnerTexts(), { message: text }).toEqual(before);
      }
    });

    test(`from ${name} the row and Umetni write over no word marked in the text`, async ({ page }) => {
      test.slow();
      // Wide enough for the bar to show the first three; "Za provjeru" is folded at every width and stands in "Svi alati".
      await page.setViewportSize({ width: 3200, height: 900 });
      const editor = await openWork(page, ...FIELDS);
      const before = await editor.locator(":scope > *").allInnerTexts();
      const leave = async () => {
        const at = await spot(page, "travnja");
        // Two double clicks closer than half a second would mark the paragraph.
        await page.waitForTimeout(600);
        await page.mouse.dblclick(at.x, at.y);
        await chosen(page, "travnja", "Mjerenja");
        await field(page).click();
      };
      const untouched = async (what: string) => {
        await refused(page, what);
        await expect(page.getByRole("dialog"), what).toHaveCount(0);
        expect(await editor.locator(":scope > *").allInnerTexts(), what).toEqual(before);
      };
      for (const tool of ["footnote", "table", "char"]) {
        const button = page.locator(`[data-editor-chrome] button[data-tool="${tool}"]`).first();
        await expect(button, tool).toBeVisible();
        await leave();
        await button.click();
        await untouched(tool);
      }
      await leave();
      await openAllTools(page, "Za provjeru");
      await expect(allTools(page).list.getByRole("option", { name: /^Za provjeru/u }).first()).toHaveAttribute("aria-disabled", "true");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      for (const label of [/^Za provjeru/u, /^Znakovi/u, /^Fusnota/u, /^Tablica/u, /^Formula$/u, /^Vlastite fraze/u]) {
        await leave();
        await clickBarTool(page, "insert", /^Umetni/u);
        await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: label }).click();
        await untouched(label.source);
      }
      // With nothing marked an insertion only adds, so it still opens.
      const at = await spot(page, "rujna");
      await page.mouse.click(at.x, at.y);
      await chosen(page, "", "Mjerenja");
      await field(page).click();
      await clickBarTool(page, "insert", /^Umetni/u);
      await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Znakovi/u }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
    });
  }

  test("from a title the button of a heading opens no reference over a word marked in it", async ({ page }) => {
    const editor = await openWork(page, ...CITED, ...FIELDS);
    // Repagination can move a page footer across a note. Keep the order and
    // text of both the document blocks and the generated page labels.
    const snapshot = () => editor.locator(":scope > *").evaluateAll(nodes => {
      const blocks: string[] = [];
      const labels: string[] = [];
      for (const node of nodes) {
        const group = node.matches('.ductura-page-gap[aria-hidden="true"]') ? labels : blocks;
        group.push((node as HTMLElement).innerText);
      }
      return { blocks, labels };
    });
    const before = await snapshot();
    const [, field] = ELSEWHERE[0];
    const at = await spot(page, "gredica");
    await page.mouse.dblclick(at.x, at.y);
    await chosen(page, "gredica", "Zalijevanje");
    await field(page).click();
    await chooseHere(page, "Naslov", "Uputi na ovaj naslov");
    await refused(page, "marked");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await snapshot()).toEqual(before);
    // With nothing marked the reference only adds, so its window opens.
    await page.waitForTimeout(600);
    await page.mouse.click(at.x, at.y);
    await chosen(page, "", "Zalijevanje");
    await field(page).click();
    await chooseHere(page, "Naslov", "Uputi na ovaj naslov");
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("from a field beside the sheet the button of the table removes nothing", async ({ page }) => {
    await startWithEditorPanel(page);
    const editor = await openWork(page, ...FIELDS);
    const table = editor.locator('[data-atom="table"]');
    await page.getByRole("gridcell", { name: "Uz potok" }).click();
    await page.getByRole("button", { name: "Odgovori", exact: true }).first().click();
    const field = page.getByRole("textbox", { name: /odgovor/iu }).first();
    await field.click();
    await expect(field).toBeFocused();
    await chooseHere(page, "Tablica", "Ukloni");
    await refused(page, "Ukloni");
    await expect(table).toHaveCount(1);
    await field.click();
    await clickBarTool(page, "convert", /^Uredi/u);
    await page.getByRole("menuitem", { name: /^Obriši odlomak/u }).click();
    const alerts = page.getByRole("region", { name: "Obavijesti" }).getByRole("alert");
    await expect(alerts.filter({ hasText: "To ovdje nije moguće." })).toHaveCount(1);
    await expect(table).toHaveCount(1);
    // "Uredi tablicu", by the button of the table and by Umetni, opens no window for the cell left behind.
    await field.click();
    await chooseHere(page, "Tablica", "Uredi");
    await refused(page, "Uredi");
    const byInsert = async () => {
      await clickBarTool(page, "insert", /^Umetni/u);
      await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Uredi tablicu/u }).click();
    };
    await field.click();
    await byInsert();
    await expect(alerts.filter({ hasText: "Postavi kursor u ćeliju tablice pa otvori alat." })).toHaveCount(1);
    await expect(page.locator("[data-edit-table]")).toHaveCount(0);
    await page.getByRole("gridcell", { name: "Uz potok" }).click();
    await chooseHere(page, "Tablica", "Uredi");
    await page.locator('[data-edit-table="addRow"]').click();
    await expect(table.locator("tr")).toHaveCount(3);
    await page.getByRole("gridcell", { name: "Uz potok" }).click();
    await byInsert();
    await page.locator('[data-edit-table="removeRow"]').click();
    await expect(table.locator("tr")).toHaveCount(2);
    await expect(page.getByRole("gridcell", { name: "Uz potok" })).toHaveCount(0);
    await page.keyboard.press("Control+z");
    await page.getByRole("gridcell", { name: "Uz potok" }).click();
    await chooseHere(page, "Tablica", "Ukloni");
    await expect(table).toHaveCount(0);
  });

  test("from a cell the button of its table removes that table", async ({ page }) => {
    const editor = await openWork(page, ...FIELDS);
    await page.getByRole("gridcell", { name: "Uz potok" }).click();
    await chooseHere(page, "Tablica", "Ukloni");
    await expect(editor.locator('[data-atom="table"]')).toHaveCount(0);
    await expect(editor.locator("[data-image]")).toHaveCount(1);
  });

  test("with one table picked by its edge, the button edits the table with the cursor and removes neither", async ({ page }) => {
    const other = { ...FIELDS[0], id: id(46), rows: [["Kultura", "Sadnja"], ["Rajčica", "svibanj"]], title: "Sadnja po kulturama" };
    const editor = await openWork(page, ...FIELDS, other);
    const tables = editor.locator('[data-atom="table"]');
    await expect(tables).toHaveCount(2);
    // The corner of the block, beside its cells and fields.
    await tables.nth(0).locator("[data-table-source]").click({ position: { x: 3, y: 3 } });
    const picked = () => editor.evaluate((el) => {
      const { selection } = (el as unknown as { editor: { state: { selection: { node?: { type: { name: string } } } } } }).editor.state;
      return selection.node?.type.name;
    });
    await expect.poll(picked).toBe("table");
    await page.getByRole("gridcell", { name: "Rajčica" }).click();
    expect(await picked()).toBe("table");
    await chooseHere(page, "Tablica", "Ukloni");
    await refused(page, "Ukloni");
    await expect(tables).toHaveCount(2);
    await page.getByRole("gridcell", { name: "Rajčica" }).click();
    await chooseHere(page, "Tablica", "Uredi");
    await page.locator('[data-edit-table="addRow"]').click();
    await expect(tables.nth(1).locator("tr")).toHaveCount(3);
    await expect(tables.nth(0).locator("tr")).toHaveCount(2);
  });

  test("beside the drawn dot a click goes to the text", async ({ page }) => {
    await openWork(page);
    const at = await spot(page, "bilježi svaki");
    await page.mouse.click(at.x, at.y);
    const from = await centre(page);
    // The corner of the 48 px a finger gets, outside of the drawn 34 px.
    await page.mouse.click(from.x + 14, from.y + 14);
    await expect(ring(page)).toHaveCount(0);
    await beside(page, { x: from.x + 14, y: from.y + 14 });
    expect(await dot(page).evaluate((el) => [(el as HTMLElement).offsetWidth, (el as HTMLElement).offsetHeight])).toEqual([34, 34]);
  });

  test("after a click Tab does what it does without the ring", async ({ page }) => {
    const editor = await openWork(page);
    const at = await spot(page, "travnja");
    // At the start of a paragraph the sheet keeps the key and the cursor.
    await page.mouse.click(at.x, at.y);
    await page.keyboard.press("Home");
    const start = await spot(page, "Mj");
    await page.mouse.click(start.x - 9, start.y);
    await page.keyboard.type("A");
    await page.keyboard.press("Backspace");
    await page.mouse.click(start.x - 9, start.y);
    await centre(page);
    await page.keyboard.press("Tab");
    await expect(editor).toBeFocused();
    await expect(paragraph(page, "Mjerenja")).toHaveText("Mjerenja traju od travnja do rujna.");
    // Elsewhere the key leaves the text, past the dot. Last: the browser then scrolls the sheet to the next button, and
    // a place measured before that is another place.
    await page.mouse.click(at.x, at.y);
    await centre(page);
    await page.keyboard.press("Tab");
    await expect(page.locator("[data-editor-ring] > button:focus")).toHaveCount(0);
  });

  test("a work locked while the ring is open is not changed", async ({ page }) => {
    const editor = await openWork(page);
    const at = await spot(page, "potok");
    await page.mouse.click(at.x, at.y);
    await openByDot(page);
    await pointAt(page, "Podebljano");
    const box = (await part(page, "Podebljano").locator("text").boundingBox())!;
    await editor.evaluate((el) => { (el as unknown as { editor: { setEditable(on: boolean): void } }).editor.setEditable(false); });
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(ring(page)).toHaveCount(0);
    await expect(page.locator(".ProseMirror strong")).toHaveCount(0);
  });

  test("with less motion nothing in the ring moves", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openWork(page);
    const at = await spot(page, "potok");
    await page.mouse.click(at.x, at.y);
    await openByDot(page);
    await expect(page.locator("[data-editor-ring] [data-moves]")).toHaveCount(0);
  });
});

const emptyLine = (page: Page) => page.locator('.ProseMirror[contenteditable="true"]').first().locator(":scope > p").filter({ hasText: /^$/u }).last();
const lineSpot = async (page: Page) => {
  const box = (await emptyLine(page).boundingBox())!;
  return { x: box.x + 60, y: box.y + box.height / 2 };
};

test.describe("a cell of a table", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  const cell = (page: Page, text: string) => page.locator('.ProseMirror [data-atom="table"]:not(.ring-ghost)').getByText(text, { exact: true });
  /** In the middle of the window: Undo scrolls the sheet, and at its lower edge a dot has no room. */
  const enter = async (page: Page) => {
    await cell(page, "340").evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await cell(page, "340").click();
  };
  const grid = (page: Page) => page.locator('.ProseMirror [data-atom="table"]:not(.ring-ghost) tr').evaluateAll((rows) => rows.map((row) => [...row.children].map((one) => one.textContent)));
  const ROWS = [["Gredica", "Prinos"], ["Uz potok", "340"]];
  const texts = (page: Page) => page.locator(".ProseMirror > p").allInnerTexts();

  test("a v5 cell previews and aligns its column in one undo step", async ({ page }) => {
    const editor = await openVersion(page, 5, FIELDS[0]!);
    await enter(page);
    await openByDot(page);
    await pick(page, "Poravnaj stupac");
    await pointAt(page, "Desno");
    await expect(editor.locator('.ring-ghost [data-col="1"]').last()).toHaveCSS("text-align", "right");
    await expect(cell(page, "340")).not.toHaveCSS("text-align", "right");
    await pick(page, "Desno");
    await expect(cell(page, "Prinos")).toHaveCSS("text-align", "right");
    await expect(cell(page, "340")).toBeFocused();
    await page.keyboard.press("Control+z");
    await expect(cell(page, "Prinos")).not.toHaveCSS("text-align", "right");
    expect(await grid(page)).toEqual(ROWS);
  });

  test("after a word marked in the text its dot and ring are the cell's own, and change that table only", async ({ page }) => {
    const editor = await openWork(page, ...FIELDS);
    const text = await texts(page);
    const at = await spot(page, "travnja");
    await page.mouse.dblclick(at.x, at.y);
    await centre(page);
    for (const [name, after] of [["Novi redak", [...ROWS, ["", ""]]], ["Novi stupac", ROWS.map((row) => [...row, ""])]] as const) {
      await enter(page);
      await expect(cell(page, "340"), "only the caret until the ring opens").toHaveCSS("box-shadow", "none");
      await openByDot(page);
      expect(await ring(page).locator("[role^=menuitem]").evaluateAll((all) => all.map((one) => one.getAttribute("aria-label")))).toEqual(["Novi redak", "Novi stupac", "Ukloni", "Svi alati"]);
      await expect(cell(page, "340")).toHaveCSS("box-shadow", /inset/);
      await pointAt(page, name);
      await expect(editor.locator(".ring-ghost tr")).toHaveCount(after.length);
      expect(await grid(page), "only drawn").toEqual(ROWS);
      await expect(cell(page, "340"), "the cursor stays").toBeFocused();
      await pick(page, name);
      await expect(ring(page)).toHaveCount(0);
      await expect(editor.locator(".ring-ghost, [data-ring-cell]")).toHaveCount(0);
      expect(await grid(page)).toEqual(after);
      await expect(cell(page, "340")).toBeFocused();
      await page.keyboard.press("Control+z");
      await expect.poll(() => grid(page)).toEqual(ROWS);
    }
    expect(await texts(page)).toEqual(text);
    await expect(editor.locator("strong")).toHaveCount(0);
  });

  for (const theme of ["light", "dark"] as const) test(`five optional cell favourites survive reload and reset in ${theme}`, async ({ page }) => {
    await openWork(page, ...FIELDS);
    const settings = page.getByRole("dialog", { name: "Krug za ćeliju" });
    const keys = async (...names: string[]) => { for (const name of names) await page.keyboard.press(name); };
    const open = async () => {
      await enter(page);
      await centre(page);
      await dot(page).focus();
      await keys("Enter");
      await expect(part(page, "Novi redak")).toBeFocused();
    };
    const customise = async () => {
      await keys("ArrowLeft");
      await expect(part(page, "Svi alati")).toBeFocused();
      await keys("Enter");
      await expect(ring(page)).toHaveAttribute("aria-label", "Svi alati");
      await expect(part(page, "Novi redak")).toBeFocused();
      await keys("ArrowLeft");
      await expect(part(page, "Prilagodi")).toBeFocused();
      await keys("Enter");
      await expect(settings).toBeVisible();
    };
    await setTheme(page, theme);
    await open();
    await customise();
    const slot = (n: number) => settings.getByRole("combobox", { name: `Mjesto ${n}` });
    await expect(settings.getByRole("combobox")).toHaveCount(5);
    await slot(4).selectOption({ label: "Ukloni redak" });
    await slot(5).selectOption({ label: "Ukloni stupac" });
    await settings.getByRole("button", { name: "Spremi" }).click();
    await expect(settings).toBeHidden();
    expect(await grid(page)).toEqual(ROWS);
    await page.reload();
    await skipGuide(page);
    await setTheme(page, theme);
    await open();
    const labels = () => ring(page).locator("[role^=menuitem]").evaluateAll(all => all.map(one => one.getAttribute("aria-label")));
    expect(await labels()).toEqual(["Novi redak", "Novi stupac", "Ukloni", "Ukloni redak", "Ukloni stupac", "Svi alati"]);
    await keys("ArrowLeft", "ArrowLeft");
    await expect(part(page, "Ukloni stupac")).toBeFocused();
    expect(await grid(page)).toEqual(ROWS);
    await keys("Enter");
    await expect.poll(() => grid(page)).toEqual([["Gredica"], ["Uz potok"]]);
    await keys("Control+z");
    await expect.poll(() => grid(page)).toEqual(ROWS);
    await open();
    await customise();
    await expect(slot(4)).toHaveValue("row-remove");
    await settings.getByRole("button", { name: "Vrati zadano" }).click();
    await expect(settings).toBeHidden();
    await open();
    expect(await labels()).toEqual(["Novi redak", "Novi stupac", "Ukloni", "Svi alati"]);
    await keys("Escape");
    expect(await grid(page)).toEqual(ROWS);
  });

  test("Ukloni opens the second ring: the row, the column, the table, each one step back", async ({ page }) => {
    const editor = await openWork(page, ...FIELDS);
    const text = await texts(page);
    for (const [name, after] of [["Redak", [ROWS[0]]], ["Stupac", [["Gredica"], ["Uz potok"]]], ["Tablicu", []]] as const) {
      await enter(page);
      await openByDot(page);
      await pick(page, "Ukloni");
      await pointAt(page, name);
      expect(await grid(page), "only drawn").toEqual(ROWS);
      await pick(page, name);
      await expect.poll(() => grid(page)).toEqual(after);
      await expect(ring(page)).toHaveCount(0);
      await page.keyboard.press("Control+z");
      await expect.poll(() => grid(page)).toEqual(ROWS);
    }
    expect(await texts(page)).toEqual(text);
    await expect(editor.locator(".ring-ghost")).toHaveCount(0);
  });

  test("typing, the next cell, several cells and the text take the dot away; the right click keeps the table's menu", async ({ page }) => {
    await openWork(page, ...FIELDS);
    const click = async () => { await enter(page); await centre(page); };
    await click();
    await page.keyboard.press("Shift+Tab");
    await expect(dot(page)).toHaveCount(0);
    await click();
    await page.keyboard.press("End");
    await page.keyboard.type("5");
    await expect(dot(page)).toHaveCount(0);
    await page.keyboard.press("Backspace");
    const middle = async (text: string) => { const box = (await cell(page, text).boundingBox())!; return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; };
    await drag(page, await middle("Uz potok"), await middle("340"));
    await expect(page.locator('.ProseMirror [aria-selected="true"]')).toHaveCount(2);
    await page.waitForTimeout(700);
    await expect(dot(page)).toHaveCount(0);
    await cell(page, "340").click({ button: "right" });
    await expect(page.getByRole("menuitem", { name: "Tablica u tekst" }).or(page.getByRole("menu")).first()).toBeVisible();
    await expect(ring(page)).toHaveCount(0);
  });

  test("a press with a pull from the dot chooses at once; the ring opened by the keys goes round by arrows", async ({ page }) => {
    await openWork(page, ...FIELDS);
    await enter(page);
    const from = await centre(page);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await expect(ring(page)).toBeVisible();
    await page.mouse.move(from.x, from.y - 60, { steps: 5 });
    await expect(part(page, "Novi redak")).toHaveAttribute("data-hot", "true");
    await page.mouse.up();
    await expect.poll(() => grid(page)).toEqual([...ROWS, ["", ""]]);
    await page.keyboard.press("Control+z");
    await enter(page);
    await centre(page);
    await dot(page).focus();
    await page.keyboard.press("Enter");
    await expect(part(page, "Novi redak")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect.poll(() => grid(page)).toEqual(ROWS.map((row) => [...row, ""]));
    await expect(cell(page, "340")).toBeFocused();
    await expect(page.getByRole("status").filter({ hasText: "Dodan je stupac desno od 2. stupca." })).toBeAttached();
  });
});

test.describe("an empty line", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("its ring gives a heading, a table, a picture, a formula and a list, each previewed and never written by the look", async ({ page }) => {
    const editor = await openWork(page, LINE);
    const at = await lineSpot(page);
    const before = await editor.locator(":scope > *").count();
    await page.mouse.click(at.x, at.y);
    await beside(page, at);
    await openByDot(page);
    // The work's profile has the formula, so it leads (ED-POB-103).
    await expect.poll(() => ring(page).locator("[role^=menuitem]").evaluateAll((all) => all.map((el) => el.getAttribute("aria-label"))))
      .toEqual(["Formula", "Naslov", "Tablica", "Slika", "Popis", "Svi alati"]);
    await pointAt(page, "Tablica");
    await expect(editor.locator(".ring-ghost[data-atom=table] tr")).toHaveCount(3);
    // The drawing stands out: only the student's own text is quieted.
    expect(await page.evaluate(() => {
      const rest = [...(CSS as unknown as { highlights: Map<string, Set<Range>> }).highlights.get("ductura-ring-rest")!];
      const made = document.querySelector(".ring-ghost caption")!;
      return [rest.length, rest.some((range) => range.intersectsNode(made))];
    })).toEqual([2, false]);
    await pointAt(page, "Slika");
    await expect(editor.locator("figure.ring-ghost")).toBeVisible();
    await pointAt(page, "Formula");
    await expect(editor.locator(".ring-ghost sup")).toHaveText("k");
    await pick(page, "Naslov");
    await pointAt(page, "Naslov 1");
    await expect(editor.locator(".ring-ghost")).toHaveText("Novi naslov");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(editor.locator(".ring-ghost")).toHaveCount(0);
    await expect(editor.locator(":scope > *")).toHaveCount(before);
  });

  test("a table goes in at once, the cursor to its first cell, and one undo takes it back", async ({ page }) => {
    const editor = await openWork(page, LINE);
    const at = await lineSpot(page);
    await page.mouse.click(at.x, at.y);
    await openByDot(page);
    await pick(page, "Tablica");
    const table = editor.locator('[data-atom="table"]');
    await expect(table).toHaveCount(1);
    await expect(table.locator("[data-row]")).toHaveCount(9);
    await expect(table.locator("[data-row]").first()).toBeFocused();
    await page.keyboard.type("Gredica");
    await expect(table.locator("[data-row]").first()).toHaveText("Gredica");
    await page.keyboard.press("Tab");
    await paragraph(page, "Mjerenja traju").click();
    await page.keyboard.press("Control+z");
    await expect(table.locator("[data-row]").first()).toHaveText("");
    await page.keyboard.press("Control+z");
    await expect(table).toHaveCount(0);
    await expect(emptyLine(page)).toHaveCount(1);
  });

  test("a picture and a formula ask in the toolbar's own windows; a heading and a list are one step", async ({ page }) => {
    const editor = await openWork(page, LINE);
    const at = await lineSpot(page);
    const choose = async (...names: string[]) => {
      await page.mouse.click(at.x, at.y);
      await openByDot(page);
      for (const name of names) await pick(page, name);
      // The ring takes a moment to go, and the next press would still be its own.
      await expect(ring(page)).toHaveCount(0);
    };
    const chooser = page.waitForEvent("filechooser");
    await choose("Slika");
    await chooser;
    await choose("Formula");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("ormul");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    const list = editor.locator(":scope > p.ordered-item");
    await choose("Popis", "Brojevi");
    await expect(list).toHaveCount(1);
    await page.keyboard.press("Control+z");
    await expect(list).toHaveCount(0);
    const headings = await editor.locator("h2").count();
    await choose("Naslov", "Naslov 2");
    await expect(editor.locator("h2")).toHaveCount(headings + 1);
    await expect(editor).toBeFocused();
    await page.keyboard.type("Berba");
    await expect(editor.locator("h2").filter({ hasText: "Berba" })).toHaveCount(1);
  });

  for (const [where, keys] of [["an empty line", ["End", "ArrowRight"]], ["marked text", ["End", "Shift+Home"]]] as const) test(`a quick Tab goes to the dot of ${where} before it is shown`, async ({ page }) => {
    await openWork(page, LINE);
    const at = await spot(page, "Mjerenja");
    await page.mouse.click(at.x, at.y);
    await expect(dot(page)).toBeVisible();
    for (const key of keys) await page.keyboard.press(key);
    await page.keyboard.press("Tab");
    await expect(dot(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(ring(page)).toBeVisible();
  });

  test("the keyboard alone: the arrows to the line, Tab to the dot, the ring; Enter brings no dot", async ({ page }) => {
    const editor = await openWork(page, LINE);
    const at = await spot(page, "Mjerenja");
    await page.mouse.click(at.x, at.y);
    await page.keyboard.press("End");
    await page.keyboard.press("ArrowRight");
    await centre(page);
    await page.keyboard.press("Tab");
    await expect(dot(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(part(page, "Formula")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(part(page, "Naslov")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(part(page, "Tablica")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(editor.locator('[data-atom="table"] [data-row]').first()).toBeFocused();

    await page.mouse.click(at.x, at.y);
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(700);
    await expect(dot(page)).toHaveCount(0);
  });
});

/** Ways out of an open ring that are no press on it: a key of the sheet or the browser, the focus gone, the work locked. */
const EXITS: readonly (readonly [string, (page: Page) => Promise<unknown>])[] = [
  ...["Control+Home", "Control+End", "End", "PageDown", "Shift", "Control+c", "Control+f", "Control+k"].map((key) => [key, (page: Page) => page.keyboard.press(key)] as const),
  ["the focus gone", (page) => page.evaluate(() => (document.activeElement as HTMLElement).blur())],
  // As the page locks it: without an event.
  ["the work locked", (page) => page.locator(".ProseMirror").first().evaluate((el) => (el as unknown as { editor: { setEditable(on: boolean, tell: boolean): void } }).editor.setEditable(false, false))],
];
/** In a cell the real table is unseen while the preview stands: it must come back with every way out. */
const PLACES = [["an empty line", "Tablica", ".ring-ghost"], ["the text", "Podebljano", '[style*="font-weight"]'], ["a cell", "Novi redak", ".ring-ghost"]] as const;
for (const [where, tool, drawing] of PLACES) test.describe(`the preview over ${where}`, () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  const inCell = where === "a cell";
  const enter = async (page: Page) => {
    await openWork(page, inCell ? FIELDS[0]! : LINE);
    if (inCell) await page.getByText("340", { exact: true }).evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const at = tool === "Tablica" ? await lineSpot(page) : await spot(page, inCell ? "340" : "potok");
    await page.mouse.click(at.x, at.y);
  };
  /** Nothing drawn is left, nothing was written, and the student's own table is there to see and to press. */
  const asBefore = async (page: Page) => {
    await expect(page.locator(".ProseMirror").first().locator(drawing)).toHaveCount(0);
    await expect(page.locator(".ProseMirror strong")).toHaveCount(0);
    const table = page.locator(".ProseMirror [data-atom=table]");
    await expect(table).toHaveCount(inCell ? 1 : 0);
    if (!inCell) return;
    await expect(table.locator("tr")).toHaveCount(2);
    await expect(table).toHaveCSS("opacity", "1");
    await expect(table).toHaveCSS("pointer-events", "auto");
  };

  for (const [name, leave] of EXITS) test(`goes with the ring: ${name}`, async ({ page }) => {
    await enter(page);
    await openByDot(page);
    await pointAt(page, tool);
    const drawn = page.locator(".ProseMirror").first().locator(drawing);
    await expect(drawn).not.toHaveCount(0);
    await leave(page);
    // These move no cursor and take no focus: the ring stays, with its preview, until Esc.
    if (["Shift", "Control+c"].includes(name) || (name === "End" && tool === "Tablica")) {
      await expect(ring(page)).toBeVisible();
      await expect(drawn).not.toHaveCount(0);
      await page.keyboard.press("Escape");
    }
    await expect(ring(page)).toHaveCount(0);
    await asBefore(page);
  });

  test("goes with the ring opened by the keyboard when a window takes the focus", async ({ page }) => {
    await enter(page);
    await centre(page);
    await dot(page).focus();
    await page.keyboard.press("Enter");
    if (tool === "Tablica") {
      // Past the formula, which the work's profile puts first, and the heading.
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
    }
    await expect(part(page, tool)).toBeFocused();
    const drawn = page.locator(".ProseMirror").first().locator(drawing);
    await expect(drawn).not.toHaveCount(0);
    await page.keyboard.press("Control+f");
    await expect(ring(page)).toHaveCount(0);
    await asBefore(page);
  });
});

for (const [width, height] of [[1440, 900], [390, 844]] as const) test.describe(`the look at ${width}px`, () => {
  test.use({ viewport: { width, height }, hasTouch: width === 390, isMobile: width === 390 });

  test(`the dot, the ring and the colours pass axe in both themes at ${width}px`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await openWork(page);
    const press = async (x: number, y: number) => (width === 390 ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      const look = async (name: string) => {
        await axe(page, info, `krug-${name}-${width}-${theme}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme === "light" ? "svijetla" : "tamna"}.png` });
      };
      const word = async (name: string) => (await part(page, name).locator("text").boundingBox())!;
      const at = await spot(page, "najveća");
      await press(at.x, at.y);
      let from = await centre(page);
      await page.waitForTimeout(900); // the dot has opened
      await look("tocka");
      await press(from.x, from.y);
      await expect(part(page, "Istakni")).toBeVisible();
      await page.waitForTimeout(600);
      if (width === 1440) { const box = await word("Podebljano"); await page.mouse.move(box.x + 20, box.y + 10, { steps: 3 }); await page.waitForTimeout(400); }
      await look("krug");
      let box = await word("Istakni");
      await press(box.x + box.width / 2, box.y + box.height / 2);
      await expect(part(page, "Plavo")).toBeVisible();
      await page.waitForTimeout(600);
      box = await word("Plavo");
      if (width === 1440) { await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 3 }); await page.waitForTimeout(400); }
      await look("boje");
      await press(box.x + box.width / 2, box.y + box.height / 2);
      await expect(page.locator(".ProseMirror mark").first()).toHaveText(SECOND);
      await expect(ring(page)).toHaveCount(0);
      from = await centre(page);
      await press(from.x, from.y);
      await expect(part(page, "Istakni")).toBeVisible();
      await page.waitForTimeout(600);
      box = await word("Istakni");
      await press(box.x + box.width / 2, box.y + box.height / 2);
      await expect(part(page, "Bez boje")).toBeVisible();
      await page.waitForTimeout(600);
      box = await word("Bez boje");
      await press(box.x + box.width / 2, box.y + box.height / 2);
      await expect(page.locator(".ProseMirror mark")).toHaveCount(0);
    }
  });

  test(`the dot and the ring of an empty line pass axe in both themes at ${width}px`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await openWork(page, LINE);
    const press = async (x: number, y: number) => (width === 390 ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      const look = async (name: string) => {
        await axe(page, info, `krug-${name}-${width}-${theme}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme === "light" ? "svijetla" : "tamna"}.png` });
      };
      const at = await lineSpot(page);
      await press(at.x, at.y);
      const from = await centre(page);
      await page.waitForTimeout(900);
      await look("redak-tocka");
      await press(from.x, from.y);
      await expect(part(page, "Tablica")).toBeVisible();
      await page.waitForTimeout(600);
      if (width === 1440) await pointAt(page, "Tablica");
      await page.waitForTimeout(400);
      await look("redak-krug");
      await page.keyboard.press("Escape");
      await expect(ring(page)).toHaveCount(0);
    }
  });
});

for (const [width, height] of [[1440, 900], [390, 844]] as const) test.describe(`a cell at ${width}px`, () => {
  test.use({ viewport: { width, height }, hasTouch: width === 390 });

  test(`the ring of a cell and Ukloni pass axe in both themes at ${width}px`, async ({ page }, info) => {
    test.setTimeout(120_000);
    const editor = await openWork(page, FIELDS[0]!);
    for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      const look = async (name: string) => {
        await page.waitForTimeout(500);
        await axe(page, info, `krug-${name}-${width}-${theme}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme === "light" ? "svijetla" : "tamna"}.png` });
      };
      const cell = editor.locator('[data-atom="table"]:not(.ring-ghost)').getByText("340", { exact: true });
      await cell.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      if (width === 390) await cell.tap(); else await cell.click();
      const from = await centre(page);
      await page.waitForTimeout(900);
      if (width === 390) await page.touchscreen.tap(from.x, from.y); else await page.mouse.click(from.x, from.y);
      await expect(part(page, "Novi redak")).toBeVisible();
      await expect(page.locator("[data-table-bar]").first(), "the bar covers no part of the ring").toBeHidden();
      if (width === 1440) await pointAt(page, "Novi redak");
      await look("celija-krug");
      const word = async () => { await pointAt(page, "Ukloni"); return (await part(page, "Ukloni").locator("text").boundingBox())!; };
      if (width === 1440) await pick(page, "Ukloni"); else { const box = await word(); await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); }
      await expect(part(page, "Tablicu")).toBeVisible();
      if (width === 1440) await pointAt(page, "Stupac");
      await look("celija-ukloni");
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      await expect(ring(page)).toHaveCount(0);
      await expect(page.locator("[data-table-bar]").first()).toBeVisible();
      expect(await editor.locator(".ring-ghost").count()).toBe(0);
    }
  });
});

test.describe("returning through nested rings by touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });

  test("a tap in the middle goes back one level and closes only at the root", async ({ page }) => {
    await openWork(page);
    const at = await spot(page, "travnja");
    await page.touchscreen.tap(at.x, at.y);
    await dot(page).tap();
    await part(page, "Svi alati").locator("text").tap();
    await part(page, "Naslov").locator("text").tap();
    await expect(part(page, "Naslov 2")).toBeVisible();
    const middle = async () => {
      const box = (await ring(page).boundingBox())!;
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    };
    await middle();
    await expect(ring(page)).toHaveAttribute("aria-label", "Svi alati");
    await expect(part(page, "Naslov")).toBeVisible();
    await middle();
    await expect(part(page, "Svi alati")).toBeVisible();
    await middle();
    await expect(ring(page)).toHaveCount(0);
    await expect(paragraph(page, "Mjerenja")).toHaveText("Mjerenja traju od travnja do rujna.");
  });
});

test.describe("a finger", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a tap gives a dot with a wide place; a long press gives the menu and leaves no dot", async ({ page }) => {
    const editor = await openWork(page);
    const at = await spot(page, "travnja");
    await page.touchscreen.tap(at.x, at.y);
    await centre(page);
    expect(await dot(page).evaluate((el) => [(el as HTMLElement).offsetWidth, (el as HTMLElement).offsetHeight])).toEqual([48, 48]);

    const session = await page.context().newCDPSession(page);
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: at.x, y: at.y }] });
    // A long press arrives as this event; the test's browser does not make it from a held touch.
    await editor.locator(":scope > p").first().evaluate((el, { x, y }) =>
      el.dispatchEvent(new MouseEvent("contextmenu", { clientX: x, clientY: y, bubbles: true, cancelable: true })), at);
    await expect(page.getByRole("menu", { name: "Izbornik teksta" })).toBeVisible();
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(700);
    await expect(dot(page)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(700);
    await expect(dot(page)).toHaveCount(0);
    await page.touchscreen.tap(at.x, at.y);
    await centre(page);
    await expect(editor).toBeFocused();
  });
});
