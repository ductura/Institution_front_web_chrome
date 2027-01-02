// ED-06 (NF2-P23): the export offers "Pregled ispisa", which opens the page's own print preview, and the copy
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

// ED-PARITET-STUDENT: "Izvoz rada" in the palette opens the sample's window, whose rows are the ways out of the editor.
// (The bar's own "Izvezi" menu is there only where the row has room for it.)
const exportWindow = (page: Page) => page.getByRole("dialog", { name: "Izvoz rada", exact: true });
const row = (page: Page, name: RegExp) => exportWindow(page).getByRole("button", { name });
const ROW = {
  docx: /^Word dokument/u, print: /^Ispis i PDF/u, txt: /^Običan tekst/u, latex: /^LaTeX/u, copy: /^Stavi tekst u međuspremnik/u,
} as const;

async function openExport(page: Page) {
  await pickAllTool(page, /^Izvoz rada\b/u);
  await expect(exportWindow(page)).toBeVisible();
}

// ED-TRAKA-GORE: from the keyboard too: focus on Više, Enter, the name, Enter.
async function openExportByKeyboard(page: Page) {
  await page.getByRole("toolbar").first().getByRole("button", { name: "Svi alati i naredbe", exact: true }).focus();
  await page.keyboard.press("Enter");
  // The palette's search field has focus; typing the label highlights the first match and Enter runs it.
  const palette = allTools(page);
  await expect(palette.dialog).toBeVisible();
  await palette.search.fill("Izvoz rada");
  await expect(palette.list.getByRole("option", { name: "Izvoz rada", exact: true, selected: true })).toBeVisible();
  await page.keyboard.press("Enter");
}

async function choose(page: Page, name: keyof typeof ROW) {
  await openExport(page);
  await row(page, ROW[name]).click();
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
    await choose(page, "txt");
    const file = await pending;
    expect(file.suggestedFilename()).toBe("Ogledni seminar o gradskim vrtovima.txt");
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
    const stem = "Ana-Anić_2027_esej_Odobrena-tema-Čitanje";
    let calls = 0;
    await page.route("**/api/v1/works/*/versions", (route) => route.fulfill({ json: {
      versions: [{ kind: "checkpoint", revision: 42, savedMinute: "2026-11-25T10:00:00.000Z" }],
      nextBeforeRevision: null,
    } }));
    await page.route("**/api/v1/assignments/*/works/*/export/pdf", (route) => {
      calls += 1;
      return route.fulfill({ json: body, headers: { "X-Export-Filename": encodeURIComponent(stem + ".pdf") } });
    });
    await openEditor(page);
    await choose(page, "print");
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
      expect(file.suggestedFilename()).toBe(stem + extension);
      expect(await readFile(await file.path())).toEqual(Buffer.from(bytes, "base64"));
    }
    await dialog.getByRole("button", { name: "Sakrij pregled" }).click();
    await show.click();
    await expect(sheet.locator("canvas")).toBeVisible();
    expect(calls).toBe(1);

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await choose(page, "print");
    await show.click();
    await expect(sheet.locator("canvas")).toBeVisible();
    expect(calls).toBe(2);
  });
}

test.describe("ED-06 Izvezi", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("the export window offers every way out, the print before the copy", async ({ page }) => {
    await openEditor(page);
    await openExport(page);
    // NF-S-EVID-IZVOZ-WEB: "Preuzmi svoju evidenciju" closes the list (e2e/evidencija-izvoz.spec.ts).
    await expect(exportWindow(page).locator("button b")).toHaveText(["Word dokument", "Ispis i PDF", "Običan tekst", "TEI XML", "LaTeX",
      "Stavi tekst u međuspremnik", "Oblik stranice", "Preuzmi svoju evidenciju"]);
    // WEB-V21-STEM-LATEX-IZVOZ: the fixture's work is not in schema v4, so no file is made and the student is told why.
    const files: string[] = [];
    page.on("download", (file) => files.push(file.suggestedFilename()));
    await row(page, ROW.latex).click();
    await expect(page.getByText("Izvoz u LaTeX traži rad u novom obliku dokumenta (formule, kod).")).toBeVisible();
    expect(files).toEqual([]);
  });

  test("Pregled ispisa opens the print preview", async ({ page }) => {
    await openEditor(page);
    await choose(page, "print");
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
    await choose(page, "docx");
    expect((await download).suggestedFilename()).toMatch(/\.docx$/u);
    await expect(page.locator("[data-word-export-status]")).toHaveText("Otisak izvoza: aaaaaaaaaaaa…");
  });

  test("the copy puts the text on the clipboard and says so", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openEditor(page);
    await choose(page, "copy");
    await expect(page.getByText("Tekst je stavljen u međuspremnik.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Ogledna rečenica.");
  });

  test("a refused copy gives the student the text to copy with Ctrl+C", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("odbijeno")) } });
    });
    await openEditor(page);
    await choose(page, "copy");
    const manual = page.getByRole("dialog", { name: "Stavi tekst u međuspremnik", exact: true });
    await expect(manual).toContainText("(Ctrl+C)");
    await expect(manual.getByRole("textbox")).toHaveValue(/Ogledna rečenica\./u);
  });

  test("the window works from the keyboard", async ({ page }) => {
    await openEditor(page);
    await openExportByKeyboard(page);
    await expect(exportWindow(page).getByRole("button", { name: "Zatvori" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(row(page, ROW.docx)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(row(page, ROW.print)).toBeFocused();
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
      await choose(page, "copy");
      await expect(page.getByText("Tekst je stavljen u međuspremnik.")).toBeVisible();
      await axe(page, test.info(), `ed06-toast-${width}-${theme}`);
      await choose(page, "print");
      const dialog = page.getByRole("dialog", { name: "Pregled ispisa" });
      await expect(dialog).toBeVisible();
      await axe(page, test.info(), `ed06-print-${width}-${theme}`);
      expect(await hiddenFocus(page)).toEqual([]);
    });
  }
}
