// ED-06 (NF2-P23): "Izvezi ▾" offers "Pregled ispisa", which opens the page's own print preview, and the copy
// of the work's text says how it went in a toast (prototype ACT.copy). Invented assignment, invented server.
import { readFile } from "node:fs/promises";
import { axe, hiddenFocus, setTheme } from "./a11y/check";

import { allTools, pickAllTool } from "./fixtures/bar-tool";
import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4f";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d3f";
const SCOPE = "c".repeat(64);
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
  // evidence/open: the shared fake answers with the contract's own opened work (fixtures/test).
}

async function openEditor(page: Page) {
  await server(page);
  await page.goto(PATH);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" Ogledna rečenica.");
  return editor;
}

const exportMenu = (page: Page) => page.getByRole("button", { name: "Izvezi ▾" });
const item = (page: Page, name: string) => page.getByRole("menuitem", { name });

async function openExportMenu(page: Page) {
  if (await exportMenu(page).isVisible()) return exportMenu(page).click();
  // Folded by the prototype's fit(): Više is a menu, Izvezi one of its items.
  await pickAllTool(page, /^Izvoz rada\b/u);
}

// ED-TRAKA-GORE: from the keyboard too, Izvezi on the bar or, folded, through Više: focus, Enter, the item, Enter.
async function openExportMenuByKeyboard(page: Page) {
  if (await exportMenu(page).isVisible()) {
    await exportMenu(page).focus();
    return page.keyboard.press("Enter");
  }
  await page.getByRole("toolbar").first().getByRole("button", { name: "Svi alati i naredbe", exact: true }).focus();
  await page.keyboard.press("Enter");
  // The palette's search field has focus; typing the label highlights the first match and Enter runs it.
  const palette = allTools(page);
  await expect(palette.dialog).toBeVisible();
  await palette.search.fill("Izvoz rada");
  await expect(palette.list.getByRole("option", { name: "Izvoz rada", exact: true, selected: true })).toBeVisible();
  await page.keyboard.press("Enter");
}

async function choose(page: Page, name: string) {
  await openExportMenu(page);
  await item(page, name).click();
}

for (const width of [390, 1440]) {
  test(`TXT downloads the current UTF-8 draft locally at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const editor = await openEditor(page);
    const sentence = "Četiri žuta čamca, Šibenik i Đakovo.";
    await page.keyboard.insertText(sentence);
    const exports: string[] = [];
    page.on("request", r => { if (new URL(r.url()).pathname.includes("/export")) exports.push(r.url()); });
    const pending = page.waitForEvent("download");
    await choose(page, "Obični tekst (.txt)");
    const file = await pending;
    expect(file.suggestedFilename()).toBe("rad.txt");
    expect(await readFile(await file.path(), "utf8")).toContain(sentence);
    await expect(editor).toContainText(sentence);
    expect(exports).toEqual([]);
  });
}

async function ordinaryPdf() {
  type Vector = { route: string; name: string; response: { body: { pdfBase64: string; docxBase64: string } } };
  const path = new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url);
  const vectors = JSON.parse(await readFile(path, "utf8")) as Vector[];
  const result = vectors.find((v) => v.route === "work.export-pdf.get" && v.name === "ordinary");
  if (!result) throw new Error("Missing work.export-pdf.get vector");
  return result.response.body;
}

for (const width of [390, 1440]) {
  test(`PDF preview and both downloads use one saved snapshot at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const body = await ordinaryPdf();
    let calls = 0;
    await page.route("**/api/v1/works/*/versions", (route) => route.fulfill({ json: {
      versions: [{ kind: "checkpoint", revision: 42, savedMinute: "2026-11-25T10:00:00.000Z" }],
      nextBeforeRevision: null,
    } }));
    await page.route("**/api/v1/assignments/*/works/*/export/pdf", (route) => {
      calls += 1;
      return route.fulfill({ json: body });
    });
    await openEditor(page);
    await choose(page, "Pregled ispisa");
    const dialog = page.getByRole("dialog", { name: "Pregled ispisa" });
    const show = dialog.getByRole("button", { name: "Prikaži PDF" });
    await expect(show).toBeVisible();
    await expect(dialog).not.toContainText("FPZG");
    await expect(dialog.getByRole("button", { name: "Word iz ovog pregleda" })).toHaveCount(0);
    expect(calls).toBe(0);
    await show.click();
    const sheet = dialog.locator('figure[data-pdf-page="1"]');
    await expect(sheet.locator("canvas")).toBeVisible({ timeout: 20_000 });
    await expect(dialog).toContainText("Word i PDF nastali su iz iste verzije rada.");
    await expect(dialog.getByRole("button", { name: "Prethodni list" })).toBeDisabled();
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await expect(sheet.locator("figcaption")).toHaveCSS("height", "1px");
    const zoom = dialog.getByRole("combobox", { name: "Povećanje pregleda" });
    await zoom.selectOption("200");
    await expect.poll(() => sheet.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await zoom.selectOption("100");
    expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect(calls).toBe(1);
    for (const [label, bytes, extension] of [
      ["Preuzmi PDF", body.pdfBase64, ".pdf"], ["Word iz ovog pregleda", body.docxBase64, ".docx"],
    ] as const) {
      const pending = page.waitForEvent("download");
      await dialog.getByRole("button", { name: label }).click();
      const file = await pending;
      expect(file.suggestedFilename().endsWith(extension)).toBe(true);
      expect(await readFile(await file.path())).toEqual(Buffer.from(bytes, "base64"));
    }
    await dialog.getByRole("button", { name: "Sakrij pregled" }).click();
    await show.click();
    await expect(sheet.locator("canvas")).toBeVisible();
    expect(calls).toBe(1);

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await choose(page, "Pregled ispisa");
    await show.click();
    await expect(sheet.locator("canvas")).toBeVisible();
    expect(calls).toBe(2);
  });
}

test.describe("ED-06 Izvezi", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("Izvezi offers Pregled ispisa before the copy", async ({ page }) => {
    await openEditor(page);
    await openExportMenu(page);
    const names = await page.getByRole("menuitem").allInnerTexts();
    // WEB-V21-STEM-LATEX-IZVOZ: the LaTeX item follows; the fixture's work is not in schema v4, so it is off and says why.
    // NF-S-EVID-IZVOZ-WEB: "Preuzmi svoju evidenciju" closes the list (e2e/evidencija-izvoz.spec.ts).
    expect(names.map((n) => n.trim().split("\n")[0])).toEqual(["Izvoz rada", "Word (.docx)", "Pregled ispisa", "Stavi tekst rada u međuspremnik", "Obični tekst (.txt)", "LaTeX (.tex)", "Preuzmi svoju evidenciju"]);
    await expect(item(page, "LaTeX (.tex)")).toBeDisabled();
  });

  test("Pregled ispisa opens the print preview", async ({ page }) => {
    await openEditor(page);
    await choose(page, "Pregled ispisa");
    await expect(page.getByRole("dialog", { name: "Pregled ispisa" })).toBeVisible();
  });

  test("Word downloads the server's saved version directly from Izvezi", async ({ page }) => {
    const docx = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    await page.route("**/api/v1/works/*/versions", (route) => route.fulfill({ json: {
      versions: [{ kind: "checkpoint", revision: 42, savedMinute: "2026-11-25T10:00:00.000Z" }],
      nextBeforeRevision: null,
    } }));
    await page.route("**/api/v1/works/*/export?*", (route) => {
      const request = route.request();
      expect(new URL(request.url()).searchParams.get("versionId")).toBe("42");
      expect(request.headers().accept).toBe(docx);
      return route.fulfill({ contentType: docx, body: Buffer.from("PK ogledni dokument"),
        headers: { "X-Export-Snapshot-Sha256": "a".repeat(64) } });
    });
    await openEditor(page);
    const download = page.waitForEvent("download");
    await choose(page, "Word (.docx)");
    expect((await download).suggestedFilename()).toMatch(/\.docx$/u);
    await expect(page.locator("[data-word-export-status]")).toHaveText("Otisak izvoza: aaaaaaaaaaaa…");
  });

  test("the copy puts the text on the clipboard and says so", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openEditor(page);
    await choose(page, "Stavi tekst rada u međuspremnik");
    await expect(page.getByText("Tekst je stavljen u međuspremnik.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Ogledna rečenica.");
  });

  test("a refused copy tells the student to use Ctrl+C", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("odbijeno")) } });
    });
    await openEditor(page);
    await choose(page, "Stavi tekst rada u međuspremnik");
    await expect(page.getByText("Nije uspjelo. Označite tekst i upotrijebite Ctrl+C.")).toBeVisible();
  });

  test("the menu works from the keyboard", async ({ page }) => {
    await openEditor(page);
    await openExportMenuByKeyboard(page);
    await expect(item(page, "Izvoz rada")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(item(page, "Word (.docx)")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(item(page, "Pregled ispisa")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Pregled ispisa" })).toBeVisible();
  });
});

for (const width of [390, 1280]) {
  for (const theme of ["dark", "light"] as const) {
    test(`ED-06 copy toast and print preview: a11y ${width} ${theme}`, async ({ page, context }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.setViewportSize({ width, height: 900 });
      await openEditor(page);
      await setTheme(page, theme);
      await choose(page, "Stavi tekst rada u međuspremnik");
      await expect(page.getByText("Tekst je stavljen u međuspremnik.")).toBeVisible();
      await axe(page, test.info(), `ed06-toast-${width}-${theme}`);
      await choose(page, "Pregled ispisa");
      const dialog = page.getByRole("dialog", { name: "Pregled ispisa" });
      await expect(dialog).toBeVisible();
      await axe(page, test.info(), `ed06-print-${width}-${theme}`);
      expect(await hiddenFocus(page)).toEqual([]);
    });
  }
}
