// ED-POB-94: the caption and the source of a table, a picture and a listing are written where they stand, on the sheet
// itself; the picture description is offered only for the selected picture. Every value is invented.
import { createHash } from "node:crypto";
import type { Locator } from "@playwright/test";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { openClipboardWork } from "./fixtures/clipboard-work";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const id = (n: number) => `00000000-0000-4000-8000-0000000009${String(n).padStart(2, "0")}`;
const plain = (text: string) => ({ type: "text", text, marks: [] as object[] });
const document = {
  ...FIXTURE_V4,
  sources: [],
  nodes: [
    { type: "heading", id: id(10), level: 1, children: [plain("Ogledni rad")] },
    { type: "heading", id: id(11), level: 2, children: [plain("Prvi vrt")] },
    { type: "paragraph", id: id(12), children: [plain("Vrt raste polako.")] },
    { type: "table", id: id(13), rows: [["Gredica", "Broj"], ["Sjeverna", "2"]], header: true, stripes: false, landscape: false, title: "Stare gredice", source: "izrada autora" },
    { type: "paragraph", id: id(14), children: [plain("Između tablice i slike.")] },
    { type: "image", id: id(15), widthPercent: 60, align: "center", landscape: false },
    { type: "codeBlock", id: id(16), language: "python", caption: "Zbroj", children: [plain("a = 1")] },
    { type: "paragraph", id: id(17), children: [plain("Kraj rada.")] },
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

  test("a table's title and source are written on the sheet, and undo takes one step back", async ({ page }) => {
    const editor = await openWork(page);
    const caption = editor.locator('[data-atom="table"] caption');
    await expect(caption).toHaveText("Tablica 1. Stare gredice");
    await caption.click();
    const title = caption.getByRole("textbox", { name: "Naslov tablice" });
    await expect(title).toBeFocused();
    await expect(title).toHaveText("Stare gredice");
    await expect(popover(page, "Natpis tablice")).toHaveCount(0);
    await page.keyboard.press("End");
    await page.keyboard.type(" i nove");
    await page.keyboard.press("Enter");
    await expect(title).toHaveCount(0);
    await expect(caption).toHaveText("Tablica 1. Stare gredice i nove");
    await expect(editor.locator('[data-row="0"][data-col="0"]')).toBeFocused();
    await page.keyboard.press("Control+z");
    await expect(caption).toHaveText("Tablica 1. Stare gredice");

    const source = editor.locator("[data-table-source]");
    await source.click();
    await expect(source.getByRole("textbox", { name: "Izvor" })).toBeFocused();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("vlastito brojanje");
    await editor.locator("p").filter({ hasText: "Kraj rada." }).click();
    await expect(source).toHaveText("Izvor: vlastito brojanje");
    // The caret is where the click put it, so writing goes on there.
    await page.keyboard.press("End");
    await page.keyboard.type(" Dopuna.");
    await expect(editor.locator("p").filter({ hasText: "Kraj rada. Dopuna." })).toHaveCount(1);
  });

  test("undo inside a title takes back its letters and never the work around it", async ({ page }) => {
    const editor = await openWork(page);
    const last = editor.locator("p").filter({ hasText: "Kraj rada." });
    await last.click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Dopuna.");
    const caption = editor.locator('[data-atom="table"] caption');
    await caption.click();
    await page.keyboard.press("End");
    await page.keyboard.type("!");
    await page.keyboard.press("Control+z");
    const title = caption.getByRole("textbox");
    const work = editor.locator("p").filter({ hasText: "Kraj rada. Dopuna." });
    await expect(title).toHaveText("Stare gredice");
    // Cut, delete and paste, each followed by one undo more than there is to take back.
    for (const keys of [["Control+a", "Control+x"], ["Control+a", "Delete"], ["End", "Control+v"], ["End", "Control+Backspace"]]) {
      for (const key of keys) await page.keyboard.press(key);
      await expect(title).not.toHaveText("Stare gredice");
      for (let n = 0; n < 3; n += 1) await page.keyboard.press("Control+z");
      await expect(title).toHaveText("Stare gredice");
      await expect(work).toHaveCount(1);
    }
    // The same in the source.
    await page.keyboard.press("Escape");
    const source = editor.locator("[data-table-source]");
    await source.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Control+x");
    await page.keyboard.press("Control+v");
    await page.keyboard.press("Control+v");
    await expect(source.getByRole("textbox")).toHaveText("izrada autoraizrada autora");
    for (let n = 0; n < 5; n += 1) await page.keyboard.press("Control+z");
    await expect(source.getByRole("textbox")).toHaveText("izrada autora");
    await expect(work).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(caption).toHaveText("Tablica 1. Stare gredice");
  });

  test("Ctrl+A in a cell takes the cell's text, so that the next letter never replaces the work", async ({ page }) => {
    const editor = await openWork(page);
    const cell = editor.locator('[data-row="1"][data-col="0"]');
    await cell.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Južna");
    await expect(cell).toHaveText("Južna");
    await expect(editor.locator("p").filter({ hasText: "Vrt raste polako." })).toHaveCount(1);
  });

  test("a picture's title is written under it; its source is added from its window", async ({ page }) => {
    const editor = await openWork(page);
    const figure = editor.locator("figure[data-image]");
    const caption = figure.locator("figcaption");
    await caption.click();
    const title = caption.getByRole("textbox", { name: "Naslov slike" });
    await expect(title).toBeFocused();
    await page.keyboard.type("Tlocrt vrta");
    await page.keyboard.press("Escape");
    await expect(title).toHaveCount(0);
    await expect(caption).not.toContainText("Tlocrt vrta");
    await caption.click();
    await page.keyboard.type("Tlocrt vrta");
    await page.keyboard.press("Enter");
    await expect(caption).toHaveText("Slika 1. Tlocrt vrta");
    // The window of the picture's bar writes the source too.
    await figure.locator("[data-image-status]").click();
    await page.getByRole("button", { name: "Naslov i izvor" }).click();
    const window = popover(page, "Natpis slike");
    await window.getByLabel("Izvor").fill("gradski arhiv");
    await window.getByRole("button", { name: "Spremi" }).click();
    const source = figure.locator("small");
    await expect(source).toHaveText("Izvor: gradski arhiv");
    await source.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("vlastiti crtež");
    await page.keyboard.press("Enter");
    await expect(source).toHaveText("Izvor: vlastiti crtež");
  });

  test("a selected v5 picture exposes its description by keyboard and click, never on paper", async ({ page }) => {
    const attachmentId = id(80);
    const imageBase64 = await page.evaluate(() => {
      const canvas = window.document.createElement("canvas");
      canvas.width = 200;
      canvas.height = 100;
      canvas.getContext("2d")!.fillRect(0, 0, 200, 100);
      return canvas.toDataURL().split(",")[1]!;
    });
    const bytes = Buffer.from(imageBase64, "base64");
    const attachmentSha256 = createHash("sha256").update(bytes).digest("hex");
    await page.route(`**/api/v1/work-attachments/${attachmentId}`, route => route.fulfill({ json: {
      attachmentId, attachmentSha256, imageBase64, mediaType: "image/png", byteSize: bytes.length, pixelWidth: 200, pixelHeight: 100,
    } }));
    const image = { type: "image", id: id(15), widthPercent: 60, align: "left", wrap: true, landscape: false,
      title: "Vrt", source: "Izrada autora", attachmentId, attachmentSha256 };
    const { editor, stored } = await openClipboardWork(page, page.context(), [
      { type: "paragraph", id: id(12), children: [plain("Prije slike.")] }, image,
      { type: "paragraph", id: id(17), children: [plain("Poslije slike.")] },
      { type: "heading", id: id(18), level: 2, children: [plain("Zaključak")] },
      { type: "paragraph", id: id(19), children: [plain("Kraj.")] },
    ]);
    const figure = editor.locator("figure[data-image]");
    const picture = figure.locator("canvas");
    const name = "Opis slike za čitač zaslona";
    const edit = figure.getByRole("button", { name });
    const field = figure.getByRole("textbox", { name });
    await expect(edit).toBeHidden();
    await picture.click();
    await expect(edit).toBeVisible();
    await page.emulateMedia({ media: "print" });
    await expect(edit).toBeHidden();
    await page.emulateMedia({ media: "screen" });
    await page.keyboard.press("Tab");
    await expect(figure.getByRole("slider")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(edit).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(field).toBeFocused();
    await page.keyboard.insertText("Tri gredice");
    await page.keyboard.press("Enter");
    await expect(picture).toHaveAccessibleName("Tri gredice");
    await expect.poll(() => JSON.parse(stored()).nodes.find((n: { id: string }) => n.id === image.id), { timeout: 15_000 })
      .toMatchObject({ ...image, alt: "Tri gredice" });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(figure).toHaveCSS("float", "none");
    await picture.click();
    await edit.click();
    await expect(field).toHaveText("Tri gredice");
    await page.keyboard.insertText(" u vrtu");
    await page.keyboard.press("Escape");
    await expect(picture).toHaveAccessibleName("Tri gredice");
    await page.keyboard.press("Control+z");
    await expect(picture).toHaveAccessibleName("Vrt");
    await expect(figure).toHaveAttribute("data-wrap", "left");
    await expect(figure.locator("small")).toContainText("Izrada autora");
  });

  test("a picture's missing source is written where it will stand, in a field without a frame", async ({ page }) => {
    const editor = await openWork(page);
    const figure = editor.locator("figure[data-image]");
    const source = figure.locator("small");
    await expect(source).toBeHidden();
    await figure.locator("figcaption").click();
    const title = figure.getByRole("textbox", { name: "Naslov slike" });
    await expect(title).toBeFocused();
    await expect(title).toHaveCSS("outline-style", "none");
    await expect(title).toHaveCSS("border-top-width", "0px");
    // While the title is written the source keeps its pale place, and a click on it goes straight on.
    await page.keyboard.type("Tlocrt vrta");
    await source.click();
    const field = source.getByRole("textbox", { name: "Izvor" });
    await expect(field).toBeFocused();
    await expect(figure.locator("figcaption")).toHaveText("Slika 1. Tlocrt vrta");
    await page.keyboard.type("gradski arhiv");
    await page.keyboard.press("Enter");
    await expect(field).toHaveCount(0);
    await expect(source).toHaveText("Izvor: gradski arhiv");
    await page.keyboard.press("Control+z");
    await expect(source).toHaveText("");
    await expect(figure.locator("figcaption")).toHaveText("Slika 1. Tlocrt vrta");
    // Emptied again, the place stays for the next words.
    await figure.locator("figcaption").click();
    await source.click();
    await page.keyboard.type("arhiv");
    await page.keyboard.press("Escape");
    await expect(source).toHaveText("");
  });

  test("a listing's title is written in its header, and the table's bar opens the caption too", async ({ page }) => {
    const editor = await openWork(page);
    const title = editor.locator("[data-code-title]");
    await title.click();
    const field = title.getByRole("textbox", { name: "Naslov ispisa" });
    await expect(field).toBeFocused();
    await expect(popover(page, "Naslov ispisa")).toHaveCount(0);
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Zbroj gredica");
    await page.keyboard.press("Enter");
    await expect(field).toHaveCount(0);
    await expect(title).toHaveText("Ispis 1. Zbroj gredica");
    await editor.locator('[data-row="1"][data-col="1"]').click();
    await expect(popover(page, "Natpis tablice")).toHaveCount(0);
    await page.getByRole("button", { name: "Naslov i izvor" }).click();
    await expect(popover(page, "Natpis tablice").getByLabel("Naslov tablice")).toBeFocused();
  });

  test("the buttons in a listing's header are large enough to click when the sheet is scaled down", async ({ page }, info) => {
    const editor = await openWork(page);
    const buttons = editor.locator("[data-code-block] > :first-child button");
    for (const width of [1440, 1250, 1050]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(buttons).toHaveCount(3);
      for (const button of await buttons.all()) {
        await expect.poll(async () => (await button.boundingBox())!.height, { message: `${width} px` }).toBeGreaterThanOrEqual(24);
      }
    }
    for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      await axe(page, info, `listing-${theme}`);
    }
  });

  test("the places that mention a table are large enough to click, and Alt+Left in the open window leaves the caret and the field alone", async ({ page }, info) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    const editor = await openWork(page);
    await editor.locator("p").filter({ hasText: "Kraj rada." }).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Broj daje tablica 1. Vrt opisuje i tablica 1.");
    const caption = editor.locator('[data-atom="table"] caption');
    await editor.locator('[data-row="0"][data-col="0"]').click();
    await page.getByRole("button", { name: "Naslov i izvor" }).click();
    const window = popover(page, "Natpis tablice");
    const places = window.locator("[data-caption-mentions] button");
    await expect(places).toHaveCount(2);
    for (const place of await places.all()) expect((await place.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      await axe(page, info, `mentions-${theme}`);
    }
    // One jump, so that there is a place to go back to.
    await places.first().click();
    await expect(window).toHaveCount(0);
    await editor.locator('[data-row="0"][data-col="0"]').click();
    await page.getByRole("button", { name: "Naslov i izvor" }).click();
    const title = window.getByLabel("Naslov tablice");
    await title.fill("Nove gredice");
    await page.keyboard.press("Alt+ArrowLeft");
    await expect(title).toBeFocused();
    await expect(title).toHaveValue("Nove gredice");
    await page.keyboard.press("Escape");
    await expect(window).toHaveCount(0);
    await expect(caption).toHaveText("Tablica 1. Stare gredice");
  });

  test("a table only mentioned in parentheses is told apart from one the text explains", async ({ page }, info) => {
    const editor = await openWork(page);
    const last = editor.locator("p").filter({ hasText: "Kraj rada." });
    await last.click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Gredica je malo (vidi tablica 1).");
    const openWindow = async () => {
      await editor.locator('[data-row="0"][data-col="0"]').click();
      await page.getByRole("button", { name: "Naslov i izvor" }).click();
      return popover(page, "Natpis tablice");
    };
    const window = await openWindow();
    const notice = window.getByText("Ova je tablica samo spomenuta u zagradi.");
    await expect(notice).toBeVisible();
    await axe(page, info, "only-aside");
    await window.screenshot({ path: info.outputPath("only-aside.png") });
    await page.keyboard.press("Escape");
    await last.click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Tablica 1 pokazuje broj gredica.");
    await expect((await openWindow()).locator("[data-caption-mentions] button")).toHaveCount(2);
    await expect(notice).toHaveCount(0);
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a picture's and a table's title are written on the sheet of paper", async ({ page }) => {
    const editor = await openWork(page);
    const picture = editor.locator("figure[data-image] figcaption");
    await picture.tap();
    const sheet = page.locator("dialog[open]");
    await expect(picture.getByRole("textbox", { name: "Naslov slike" })).toBeFocused();
    await page.keyboard.type("Gredice u svibnju");
    await page.keyboard.press("Enter");
    await expect(sheet).toHaveCount(0);
    await expect(picture).toHaveText("Slika 1. Gredice u svibnju");
    const caption = editor.locator('[data-atom="table"] caption');
    await caption.tap();
    await expect(caption.getByRole("textbox", { name: "Naslov tablice" })).toBeFocused();
    await page.keyboard.press("End");
    await page.keyboard.type(" u lipnju");
    await page.keyboard.press("Enter");
    await expect(sheet).toHaveCount(0);
    await expect(caption).toHaveText("Tablica 1. Stare gredice u lipnju");
  });

  test("a listing's title is not cut short while it is written", async ({ page }) => {
    const editor = await openWork(page);
    const block = editor.locator("[data-code-block]");
    const title = block.locator("[data-code-title]");
    await title.tap();
    await expect(title.getByRole("textbox", { name: "Naslov ispisa" })).toBeFocused();
    await page.keyboard.press("End");
    await page.keyboard.type(" svih gredica u vrtu");
    await expect.poll(() => title.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  });
});
