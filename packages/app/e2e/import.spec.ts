// ED-20 (NF2-P19): "Uvezi tekst iz datoteke". A .docx or .pdf up to 2 MB goes to the server
// (`work.imports.post`), the preview waits for "Potvrdi uvoz" (`work.imports.confirm.post`), and only
// then is the text at the end of the work. The server is the VIZ "puno" scenario with the import
// routes answered per test. Every text, file and identifier is invented.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import type ContractVectors from "../../../src/client/migration-contract-vectors.generated.json";
import { axe, hiddenFocus, setTheme } from "./a11y/check";
import { cssTies } from "./css/pravila";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { WHOLE_IDS, WHOLE_IMPORT_ID, wholeBody, wholeReviewBody } from "../src/host/editor/import/whole-import.fixture";
import { generatedServer } from "./viz/server";
import { enterTool } from "./fixtures/bar-tool";

const IMPORT = "44444444-4444-4444-8444-444444444444";
const NODE = "55555555-5555-4555-8555-555555555555";
type Reply = { status: number; json: unknown };
type Answers = { preview: Reply; confirm: Reply; point?: Reply; review?: Reply; reviewV4?: Reply; cited?: Reply; wholeReview?: Reply; whole?: Reply; held?: Record<string, unknown>[] };

const PREVIEW: Reply = { status: 201, json: {
  importId: IMPORT, manifestSha256: "b".repeat(64), source: "import", evidenceKind: "imported", fileFormat: "docx",
  content: { schemaVersion: 2, sources: [], nodes: [
    { type: "paragraph", id: NODE, children: [{ type: "text", text: "Ogledni uvezeni odlomak o čitanju naglas.", marks: [] }] },
  ] },
  traces: [], rawByteLength: 12, fileName: "izmisljeni-rad.docx", baseRevision: 1, expiresAt: "2026-11-25T12:00:00.000Z",
} };
// Three paragraphs, so the text that enters the work is seen apart from the notes above it.
const SAMPLE = ["Ogledni podcrtani dio i formula u prvom odlomku.",
  "Drugi odlomak opisuje ogledni razred koji svaki tjedan čita naglas i vodi kratke bilješke o pročitanom.",
  "Treći odlomak zaključuje da su bilješke s vremenom postale dulje."];
const LONGER: Reply = { status: 201, json: { ...PREVIEW.json as object, content: { schemaVersion: 2, sources: [],
  nodes: SAMPLE.map((text, n) => ({ type: "paragraph", id: `88888888-8888-4888-8888-88888888888${n}`, children: [{ type: "text", text, marks: [] }] })) } } };
const CONFIRMED: Reply = { status: 200, json: { importId: IMPORT, eventId: "izmisljeni-dogadaj-1" } };

// What the server read from an invented Word file with underline, formulas and lists, without its picture.
const run = (text: string, ...marks: string[]) => ({ type: "text", text, marks: [...marks, "imported"] });
const id = (n: number) => `66666666-6666-4666-8666-66666666666${n}`;
const reviewOf = (content: unknown, omitted: unknown[], formattingOmitted?: unknown[]): Reply => ({ status: 200, json: {
  importId: "77777777-7777-4777-8777-777777777777", manifestSha256: "c".repeat(64), source: "import", evidenceKind: "imported",
  fileFormat: "docx", content, omitted, ...(formattingOmitted && { formattingOmitted }), traces: [], rawByteLength: 12, fileName: "izmisljeni-rad.docx",
} });
const REVIEW = reviewOf({ schemaVersion: 5, sources: [], nodes: [
  { type: "paragraph", id: id(1), children: [run("Ogledni "), run("podcrtani", "underline"), run(" dio i "), { type: "inlineFormula", tex: "x^2" }] },
  { type: "formula", id: id(2), tex: "a+b" },
  { type: "orderedItem", id: id(3), listStyle: "lowerLetterParen", start: 3, children: [run("Treća stavka")] },
  { type: "orderedItem", id: id(4), level: 1, children: [run("Stavka ispod nje")] },
] }, [{ omittedKind: "image", count: 1 }]);
const REVIEW_V4 = reviewOf({ schemaVersion: 4, sources: [], nodes: [{ type: "paragraph", id: id(1), children: [run("Ogledni odlomak.")] }] }, []);
const NOW = new Date(FIKSNI_DATUM).toISOString();
const NO_ROUTE: Reply = { status: 404, json: { error: "not_found" } };

/** A citation with its source exists only in document v5, so the work with a list of sources opens as one. */
const V5 = canonicalizeJcs({ schemaVersion: 5, sources: [], nodes: [{ type: "paragraph", id: id(9), children: [{ type: "text", text: "Ogledna rečenica prije uvoza.", marks: [] }] }] });
const asV5 = (body: string | undefined) => {
  const { schemaVersion: _older, ...opened } = JSON.parse(body ?? "{}") as Record<string, unknown>;
  return { ...opened, workKind: "text", workSchemaVersion: 5, revisionZeroHash: REVISION_ZERO_V5_SHA256,
    documentHash: createHash("sha256").update(V5).digest("hex"), document: Buffer.from(V5).toString("base64") };
};

async function openEditor(page: Page, answers: Answers) {
  const asked: string[] = [];
  const generated = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === "POST" && path.endsWith("/checkpoints")) {
      expect(req.postDataJSON()).toEqual({ name: "Prije uvoza", expectedRevision: 1 });
      asked.push(`point ${(req.postDataJSON() as { name: string }).name}`);
      return route.fulfill(answers.point ?? { status: 200, json: { outcome: "saved", revision: 1 } });
    }
    if (req.method() === "POST" && path.endsWith("/imports")) { asked.push("preview"); return route.fulfill({ status: answers.preview.status, json: answers.preview.json }); }
    if (req.method() === "POST" && path.endsWith("/confirm") && path.includes("/imports/")) { asked.push("confirm"); return route.fulfill({ status: answers.confirm.status, json: answers.confirm.json }); }
    const review = req.method() !== "POST" ? undefined : path.endsWith("/imports/preview") ? "v4" : path.endsWith("/imports/review") ? "v5" : path.endsWith("/imports/review-cited") ? "cited" : undefined;
    if (review) { asked.push(`review ${review}`); return route.fulfill((review === "v4" ? answers.reviewV4 : review === "v5" ? answers.review : answers.cited) ?? NO_ROUTE); }
    if (req.method() === "POST" && path.endsWith("/imports/review-file")) { asked.push("review file"); return route.fulfill(answers.wholeReview ?? NO_ROUTE); }
    if (req.method() === "POST" && path.endsWith("/imports/file")) { asked.push("file"); return route.fulfill(answers.whole ?? NO_ROUTE); }
    if (answers.held && path.includes("/source-records")) {
      const row = (record: Record<string, unknown>) => ({ id: record.id, record, missing: [], requirement: null, createdAt: NOW, updatedAt: NOW });
      if (req.method() === "GET") return route.fulfill({ status: 200, json: { sources: answers.held.map(row) } });
      const { record } = req.postDataJSON() as { record: Record<string, unknown> };
      asked.push(`source ${String(record.title)}`);
      answers.held.push(record);
      return route.fulfill({ status: 200, json: row(record) });
    }
    const result = generated.answer("student", req.method(), path);
    if (result === "hang") return undefined;
    if (answers.held && path === "/api/v1/evidence/open") return route.fulfill({ json: asV5(result.body) });
    return route.fulfill(result);
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  return { asked, dialog: page.getByRole("dialog") };
}

async function press(page: Page, name: string) {
  const button = page.getByRole("button", { name, exact: true }).first();
  await button.focus();
  await page.keyboard.press("Enter");
}

// ED-60: the dialog opens from a list of commands (Umetni, and Naredbe / Ctrl+K, which a phone has too), not from a button under it.
async function fromMenu(page: Page, name: string) {
  await page.locator(".ProseMirror").first().click();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  // A phone opens the list without the keyboard (no initial focus), so the search field is focused the way a person would.
  await page.getByRole("dialog").getByRole("combobox", { name: "Pretraži naredbe" }).focus();
  await page.keyboard.type(name);
  await enterTool(page);
}

const file = (name: string, size = 12) => ({ name, mimeType: "application/octet-stream", buffer: Buffer.alloc(size, 1) });

for (const { width, theme } of [{ width: 1280, theme: "dark" as const }, { width: 390, theme: "light" as const }]) {
  test.describe(`ED-20 Uvezi tekst iz datoteke ${width} px, ${theme}`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("the preview adds nothing until Potvrdi uvoz, then the text is at the end of the work", async ({ page }, info) => {
      const { dialog, asked } = await openEditor(page, { preview: PREVIEW, confirm: CONFIRMED });
      await setTheme(page, theme);
      await fromMenu(page, "Uvezi Word ili tekst");
      await expect(dialog.getByRole("heading", { name: "Uvezi tekst iz datoteke" })).toBeVisible();
      await expect(dialog.getByText("Datoteka (.docx ili .pdf, do 2 MB)")).toBeVisible();
      await axe(page, info, `import-pick-${width}-${theme}`);
      await dialog.getByLabel("Datoteka (.docx ili .pdf, do 2 MB)").setInputFiles(file("izmisljeni-rad.docx"));
      await press(page, "Pregledaj uvoz");
      await expect(dialog.getByRole("heading", { name: "Pregled uvoza" })).toBeVisible();
      await expect(dialog.getByText("izmisljeni-rad.docx, 6 riječi")).toBeVisible();
      await expect(dialog.getByRole("status")).toHaveText("Pregled čeka Vašu potvrdu. Ništa nije dodano u rad.");
      await expect(page.locator(".ProseMirror").first()).not.toContainText("Ogledni uvezeni odlomak");
      await axe(page, info, `import-preview-${width}-${theme}`);
      expect(await hiddenFocus(page)).toEqual([]);

      await press(page, "Potvrdi uvoz");
      await expect(dialog).toHaveCount(0);
      await expect(page.locator(".ProseMirror").first()).toContainText("Ogledni uvezeni odlomak o čitanju naglas.");
      await expect(page.getByText("Uvezeno 6 riječi, označeno kao uvezeno.")).toBeAttached();
      // R-139: the state of the work before the import is named first.
      expect(asked).toEqual(["preview", "review file", "review cited", "review v5", "review v4", "point Prije uvoza", "confirm"]);
    });

    test("a wrong format and a file over 2 MB are refused before any request", async ({ page }, info) => {
      const { dialog, asked } = await openEditor(page, { preview: PREVIEW, confirm: CONFIRMED });
      await setTheme(page, theme);
      await fromMenu(page, "Uvezi Word ili tekst");
      const input = dialog.getByLabel("Datoteka (.docx ili .pdf, do 2 MB)");
      await input.setInputFiles(file("izmisljeni-rad.odt"));
      await press(page, "Pregledaj uvoz");
      await expect(dialog.getByRole("alert")).toHaveText("Podržani su samo .docx i .pdf.");
      await axe(page, info, `import-error-${width}-${theme}`);
      await input.setInputFiles(file("izmisljeni-rad.pdf", 2 * 1024 * 1024 + 1));
      await press(page, "Pregledaj uvoz");
      await expect(dialog.getByRole("alert")).toHaveText("Datoteka je veća od 2 MB. Odaberite manju ili zalijepite tekst.");
      expect(asked).toEqual([]);
    });
  });
}

test.describe("ED-20 Uvezi tekst iz datoteke, odgovori poslužitelja", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("a PDF without a text layer is named as such", async ({ page }) => {
    const { dialog } = await openEditor(page, { preview: { status: 422, json: { code: "pdf_no_text_layer" } }, confirm: CONFIRMED });
    await fromMenu(page, "Uvezi Word ili tekst");
    await dialog.getByLabel("Datoteka (.docx ili .pdf, do 2 MB)").setInputFiles(file("izmisljeni-sken.pdf"));
    await press(page, "Pregledaj uvoz");
    await expect(dialog.getByRole("alert")).toHaveText("PDF nema sloj teksta, na primjer kad je skeniran. Odaberite DOCX ili PDF s tekstom.");
  });

  test("nothing is imported when the earlier state cannot be kept, and a second try goes through (R-139)", async ({ page }) => {
    const answers: Answers = { preview: PREVIEW, confirm: CONFIRMED, point: { status: 503, json: { error: "unavailable" } } };
    const { dialog, asked } = await openEditor(page, answers);
    await fromMenu(page, "Uvezi Word ili tekst");
    await dialog.getByLabel("Datoteka (.docx ili .pdf, do 2 MB)").setInputFiles(file("izmisljeni-rad.docx"));
    await press(page, "Pregledaj uvoz");
    await dialog.getByText("Više", { exact: true }).click();
    await expect(dialog.getByText("Zadnja verzija rada na poslužitelju u povijesti dobiva naziv „Prije uvoza”. Ako već ima naziv, zadržava ga.")).toBeVisible();
    await press(page, "Potvrdi uvoz");
    await expect(dialog.getByRole("alert")).toHaveText("Nismo uspjeli sačuvati stanje prije uvoza, pa tekst nije uvezen. Pokušajte ponovno.");
    if (process.env.IMPORT_SHOTS) await page.screenshot({ path: `${process.env.IMPORT_SHOTS}/r139.png` });
    await expect(page.locator(".ProseMirror").first()).not.toContainText("Ogledni uvezeni odlomak");
    expect(asked).not.toContain("confirm");
    delete answers.point;
    await press(page, "Potvrdi uvoz");
    await expect(dialog).toHaveCount(0);
    await expect(page.locator(".ProseMirror").first()).toContainText("Ogledni uvezeni odlomak o čitanju naglas.");
  });

  test("when the work changed since the preview nothing is added and the student starts over", async ({ page }) => {
    const { dialog } = await openEditor(page, { preview: PREVIEW, confirm: { status: 409, json: { code: "import_revision_changed" } } });
    await fromMenu(page, "Uvezi Word ili tekst");
    await dialog.getByLabel("Datoteka (.docx ili .pdf, do 2 MB)").setInputFiles(file("izmisljeni-rad.docx"));
    await press(page, "Pregledaj uvoz");
    await press(page, "Potvrdi uvoz");
    await expect(dialog.getByRole("alert")).toHaveText("Rad se u međuvremenu promijenio. Odaberite datoteku ponovno.");
    await expect(dialog.getByLabel("Datoteka (.docx ili .pdf, do 2 MB)")).toBeVisible();
    await expect(page.locator(".ProseMirror").first()).not.toContainText("Ogledni uvezeni odlomak");
  });

  test("offline the import asks for the network", async ({ page, context }) => {
    const { dialog, asked } = await openEditor(page, { preview: PREVIEW, confirm: CONFIRMED });
    await fromMenu(page, "Uvezi Word ili tekst");
    await dialog.getByLabel("Datoteka (.docx ili .pdf, do 2 MB)").setInputFiles(file("izmisljeni-rad.docx"));
    await context.setOffline(true);
    await press(page, "Pregledaj uvoz");
    await expect(dialog.getByRole("alert")).toHaveText("Uvoz traži vezu s mrežom. Tekst možete zalijepiti.");
    await context.setOffline(false);
    expect(asked).toEqual([]);
  });
});

// UVOZ-WEB: the page runs under the real policy of the built app, so the review may not add a refused style or script.
test.describe("UVOZ-WEB pregled Worda s podcrtanim tekstom, formulama i popisom", () => {
  for (const width of [1440, 390]) {
    test(`says what the file holds and what is not saved, without a CSP violation, ${width} px`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript(() => {
        const seen: string[] = [];
        Object.assign(window, { __importCsp: seen });
        document.addEventListener("securitypolicyviolation", (event) => seen.push(`${event.violatedDirective} ${event.blockedURI}`));
      });
      const { dialog, asked } = await openEditor(page, { preview: LONGER, review: REVIEW, confirm: CONFIRMED });
      await setTheme(page, "dark");
      await fromMenu(page, "Uvezi Word ili tekst");
      await dialog.getByLabel("Datoteka (.docx ili .pdf, do 2 MB)").setInputFiles(file("izmisljeni-rad.docx"));
      await press(page, "Pregledaj uvoz");
      await dialog.getByText("Više", { exact: true }).click();
      await expect(dialog.getByRole("listitem")).toHaveText([
        "Slike i crteži 1", "Odlomci 1", "Numerirane stavke popisa 2", "Podcrtani dijelovi teksta 1", "Formule 2",
        "Razine popisa 2", "Posebne oznake popisa a)", "Zadani početni brojevi popisa 3",
      ]);
      await expect(dialog.getByText("Uvozom se još ne sprema: podcrtavanje, formule, numeriranje, oznake i razine popisa, slike, fusnote, struktura tablica. To u radu dodajte ručno.")).toBeVisible();
      await expect(dialog.getByRole("region", { name: "Tekst koji ulazi u rad" }).getByRole("paragraph")).toHaveText(SAMPLE);
      await expect(dialog.getByRole("status")).toHaveText("Pregled čeka Vašu potvrdu. Ništa nije dodano u rad.");
      expect(await page.evaluate(cssTies)).toEqual([]);
      expect(asked).toEqual(["preview", "review file", "review cited", "review v5"]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await axe(page, info, `import-review-${width}-dark`);
      if (process.env.IMPORT_SHOTS) await page.screenshot({ path: `${process.env.IMPORT_SHOTS}/uvoz-pregled-${width}.png` });
      if (process.env.IMPORT_SHOTS) {
        await dialog.getByText("Zadnja verzija rada na poslužitelju").scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${process.env.IMPORT_SHOTS}/uvoz-pregled-${width}-kraj.png` });
      }
      expect(await page.evaluate(() => (window as unknown as { __importCsp: string[] }).__importCsp)).toEqual([]);
    });
  }

  test("text hidden in Word is visible in the preview and enters the work only after confirmation", async ({ page }) => {
    const hidden = "Ogledni skriveni navod.";
    const text = `Prije. ${hidden} Poslije.`;
    const paragraph = { type: "paragraph", id: NODE, children: [{ type: "text", text, marks: [] }] };
    const preview = { ...PREVIEW, json: { ...PREVIEW.json as object, content: { schemaVersion: 2, sources: [], nodes: [paragraph] } } };
    const review = reviewOf({ schemaVersion: 5, sources: [], nodes: [
      { ...paragraph, children: [run(text)] },
    ] }, [], [{ kind: "hiddenText", count: 1 }]);
    const answers: Answers = { preview, review, confirm: CONFIRMED };
    const { dialog, asked } = await openEditor(page, answers);
    const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
    const before = await editor.innerText();
    const inspect = async () => {
      await fromMenu(page, "Uvezi Word ili tekst");
      await dialog.getByLabel("Datoteka (.docx ili .pdf, do 2 MB)").setInputFiles(file("izmisljeni-rad.docx"));
      await press(page, "Pregledaj uvoz");
      await expect(dialog.getByText("Tekst koji se u Wordu ne prikazuje, a u radu postaje vidljiv 1")).toBeVisible();
      const shown = dialog.getByRole("region", { name: "Tekst koji ulazi u rad" }).getByRole("paragraph");
      await expect(shown).toBeVisible();
      await expect(shown).toHaveText(text, { useInnerText: true });
      expect(await editor.innerText()).toBe(before);
    };

    await inspect();
    await press(page, "Odustani");
    await expect(dialog).toHaveCount(0);
    expect(await editor.innerText()).toBe(before);
    expect(asked).toEqual(["preview", "review file", "review cited", "review v5"]);

    // The second preview has its own identity. Do not confirm the cancelled one or the read-only review.
    const next = { importId: id(9), manifestSha256: "d".repeat(64) };
    answers.preview = { ...preview, json: { ...preview.json, ...next } };
    answers.confirm = { ...CONFIRMED, json: { ...CONFIRMED.json as object, importId: next.importId } };
    await inspect();
    const confirmation = page.waitForRequest(req => req.method() === "POST" && req.url().endsWith(`/imports/${next.importId}/confirm`));
    await press(page, "Potvrdi uvoz");
    expect((await confirmation).postDataJSON()).toEqual(next);
    await expect(dialog).toHaveCount(0);
    const imported = editor.locator("p").filter({ hasText: hidden });
    await expect(imported).toBeVisible();
    await expect(imported).toHaveText(text, { useInnerText: true });
    expect(asked).toEqual(["preview", "review file", "review cited", "review v5", "preview", "review file", "review cited", "review v5", "point Prije uvoza", "confirm"]);
  });

  // UVOZ-IZOSTAVLJENO-WEB
  const KINDS = ["alignment", "bold", "caps", "color", "fontSize", "headingLevel", "headingNumber", "highlight", "indent", "italic", "laterKind", "lineBreak",
    "link", "listMarker", "pageBreak", "strikethrough", "subscript", "superscript", "symbol", "tab", "underline", "underlineStyle"];
  for (const { name, left, rows } of [
    { name: "jedan", left: [{ kind: "strikethrough", count: 2 }], rows: ["Oblik koji se ne prenosi, među ostalim precrtano (2)"] },
    // UVOZ-SKRIVENI-TEKST-WEB
    { name: "skriveni", left: [{ kind: "hiddenText", count: 2 }, { kind: "strikethrough", count: 2 }, { kind: "symbol", count: 3 }], rows: [
      "Znakovi iz fonta sa simbolima koji se ne prenose ispravno 3", "Tekst koji se u Wordu ne prikazuje, a u radu postaje vidljiv 2", "Oblik koji se ne prenosi, među ostalim precrtano (2)",
    ] },
    { name: "mnogo", left: KINDS.map((kind, n) => ({ kind, count: n + 1 })), rows: [
      "Znakovi iz fonta sa simbolima koji se ne prenose ispravno 19",
      "Oblik koji se ne prenosi, među ostalim podebljano (2), kurziv (10), podcrtano (21), dvostruko i drugo posebno podcrtavanje (22), precrtano (16), isticanje (8), boja teksta (4), veličina slova (5), velika slova (3), eksponent (18), indeks (17), razina naslova (6), broj naslova (7), oznaka stavke (14), poravnanje (1), uvlaka (9), tabulator (20), prijelom retka (12), prijelom stranice (15), odredište poveznice (13), drugo oblikovanje (11)",
    ] },
  ]) for (const width of [1440, 390]) {
    test(`names the formatting left out in one row, ${name}, ${width} px`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      const { content } = REVIEW.json as { content: unknown };
      const { dialog } = await openEditor(page, { preview: LONGER, review: reviewOf(content, [{ omittedKind: "image", count: 1 }], left), confirm: CONFIRMED });
      await setTheme(page, "dark");
      await fromMenu(page, "Uvezi Word ili tekst");
      await dialog.getByLabel("Datoteka (.docx ili .pdf, do 2 MB)").setInputFiles(file("izmisljeni-rad.docx"));
      await press(page, "Pregledaj uvoz");
      const list = dialog.getByRole("heading", { name: "Izostavljeno ili pojednostavljeno" }).locator("xpath=following-sibling::*[1]");
      await expect(list.getByRole("listitem")).toHaveText(["Slike i crteži 1", ...rows]);
      expect(await page.evaluate(cssTies)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await axe(page, info, `import-formatting-${name}-${width}-dark`);
      if (process.env.IMPORT_SHOTS) {
        await list.evaluate((element) => element.scrollIntoView({ block: "center" }));
        await page.screenshot({ path: `${process.env.IMPORT_SHOTS}/uvoz-izostavljeno-${name}-${width}.png` });
      }
    });
  }

  test("a server without the v5 review is asked for the v4 one, any other refusal is not", async ({ page }) => {
    const answers: Answers = { preview: PREVIEW, review: NO_ROUTE, reviewV4: REVIEW_V4, confirm: CONFIRMED };
    const { dialog, asked } = await openEditor(page, answers);
    await fromMenu(page, "Uvezi Word ili tekst");
    const input = dialog.getByLabel("Datoteka (.docx ili .pdf, do 2 MB)");
    await input.setInputFiles(file("izmisljeni-rad.docx"));
    await press(page, "Pregledaj uvoz");
    await dialog.getByText("Više", { exact: true }).click();
    await expect(dialog.getByRole("listitem")).toHaveText(["Odlomci 1"]);
    await expect(dialog.getByText("Uvozom se još ne sprema")).toHaveCount(0);
    expect(asked).toEqual(["preview", "review file", "review cited", "review v5", "review v4"]);

    asked.length = 0;
    answers.review = { status: 503, json: { error: "unavailable" } };
    await page.keyboard.press("Escape");
    await fromMenu(page, "Uvezi Word ili tekst");
    await input.setInputFiles(file("izmisljeni-rad.docx"));
    await press(page, "Pregledaj uvoz");
    await expect(dialog.getByText("Podcrtavanje, formule, numeriranje i razine popisa, slike, fusnote i struktura tablica uvozom se još ne spremaju.")).toBeVisible();
    await expect.poll(() => asked).toContain("review v5");
    await page.waitForLoadState("networkidle");
    expect(asked).toEqual(["preview", "review file", "review cited", "review v5"]);
  });
});

// ED-POB-34: the server's own example of a file with Zotero and Mendeley citations.
test.describe("ED-POB-34 navodi i izvori iz Worda", () => {
  const vectors = JSON.parse(readFileSync(new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as typeof ContractVectors;
  const cited: Reply = { status: 200, json: vectors.find(({ name }) => name === "review-cited-zotero-and-mendeley")!.response.body };
  const shown = "Šume su stare (Šumić 2019, 12), a rijeke još starije (Rijekić 2021).";
  const preview: Reply = { status: 201, json: { ...PREVIEW.json as object, content: { schemaVersion: 2, sources: [], nodes: [
    { type: "paragraph", id: NODE, children: [{ type: "text", text: shown, marks: [] }] },
  ] } } };
  const article = { id: id(8), type: "article", title: "Moj zapis članka o rijekama", year: 2021, doi: "10.1234/ogled.1" };

  for (const { width, theme } of [1440, 820, 390].flatMap((width) => [{ width, theme: "light" as const }, { width, theme: "dark" as const }])) {
    test(`shows the sources, links the one with the same DOI and adds only the other, ${width} px, ${theme}`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      const held: Record<string, unknown>[] = [article];
      const { dialog, asked } = await openEditor(page, { preview, cited, confirm: CONFIRMED, held });
      const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
      const before = await editor.innerText();
      await setTheme(page, theme);
      await fromMenu(page, "Uvezi Word ili tekst");
      await dialog.getByLabel("Datoteka (.docx ili .pdf, do 2 MB)").setInputFiles(file("izmisljeni-rad.docx"));
      await press(page, "Pregledaj uvoz");
      await dialog.getByText("Više", { exact: true }).click();
      await expect(dialog.getByText("Navoda: 2, izvora: 2.")).toBeVisible();
      await expect(dialog.getByRole("checkbox", { name: /Poveži s postojećim/ })).toBeChecked();
      await expect(dialog.getByText("Dodaje se kao novi izvor.")).toHaveCount(1);
      await expect(dialog.getByText("Običan tekst ostaju navodi u fusnotama")).toBeVisible();
      await expect(dialog.getByRole("status")).toHaveText("Pregled čeka Vašu potvrdu. Ništa nije dodano u rad.");
      expect(asked).toEqual(["preview", "review file", "review cited"]);
      expect(await page.evaluate(cssTies)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await axe(page, info, `import-sources-${width}-${theme}`);
      if (process.env.IMPORT_SHOTS) {
        await dialog.getByRole("heading", { name: "Izvori iz Zotera i Mendeleya" }).evaluate((element) => element.scrollIntoView({ block: "start" }));
        await page.screenshot({ path: `${process.env.IMPORT_SHOTS}/izvori-${width}-${theme}.png` });
      }

      await press(page, "Potvrdi uvoz");
      await expect(dialog).toHaveCount(0);
      expect(asked.slice(3)).toEqual(["point Prije uvoza", "source Ogledna knjiga o šumama", "confirm"]);
      expect(held[0]).toEqual(article);
      await expect(page.getByText("Preneseno navoda s izvorima: 2.")).toBeAttached();
      await expect(editor).toContainText("Šume su stare");
      await expect(editor.locator("[data-source-id]")).toHaveCount(2);
      await page.keyboard.press("Control+z");
      await expect.poll(() => editor.innerText()).toBe(before);
    });
  }
});

test.describe("ED-POB-62 cijeli Word u radu", () => {
  for (const { width, theme } of [1440, 820, 390].flatMap((width) => [{ width, theme: "light" as const }, { width, theme: "dark" as const }])) {
    test(`a table, a picture, a formula and a footnote enter the work with the confirmation, ${width} px, ${theme}`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      const preview: Reply = { status: 201, json: { ...PREVIEW.json as object, content: { schemaVersion: 2, sources: [], nodes: [
        { type: "paragraph", id: NODE, children: [{ type: "text", text: "Ogledni odlomak novi redak", marks: [] }] },
        { type: "paragraph", id: WHOLE_IDS.last, children: [{ type: "text", text: "Ogledni kraj.", marks: [] }] },
      ] } } };
      const { dialog, asked } = await openEditor(page, { preview, wholeReview: { status: 200, json: wholeReviewBody() }, whole: { status: 201, json: wholeBody() },
        confirm: { status: 200, json: { importId: WHOLE_IMPORT_ID, eventId: "izmisljeni-dogadaj-1" } }, held: [] });
      const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
      const before = await editor.innerText();
      await setTheme(page, theme);
      await fromMenu(page, "Uvezi Word ili tekst");
      await dialog.getByLabel("Datoteka (.docx ili .pdf, do 2 MB)").setInputFiles(file("izmisljeni-rad.docx"));
      await press(page, "Pregledaj uvoz");
      await dialog.getByText("Više", { exact: true }).click();
      const said = dialog.getByText("U rad ulaze i tablice, slike, formule, fusnote i popisi.");
      await expect(said).toBeVisible();
      expect(asked).toEqual(["preview", "review file"]);
      expect(await editor.innerText()).toBe(before);
      expect(await page.evaluate(cssTies)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await axe(page, info, `import-whole-${width}-${theme}`);
      if (process.env.IMPORT_SHOTS) {
        await said.evaluate((element) => element.scrollIntoView({ block: "center" }));
        await page.screenshot({ path: `${process.env.IMPORT_SHOTS}/cijeli-${width}-${theme}.png` });
      }

      await press(page, "Potvrdi uvoz");
      await expect(dialog).toHaveCount(0);
      expect(asked.slice(2)).toEqual(["point Prije uvoza", "file", "confirm"]);
      await expect(editor.locator("table")).toContainText("Razred");
      for (const kind of ["[data-footnote]", "[data-formula]", "figure[data-image]"]) await expect(editor.locator(kind), kind).toHaveCount(1);
      await expect(editor.locator("[data-imported]").filter({ hasText: "Ogledni kraj." })).toHaveCount(1);
      await page.keyboard.press("Control+z");
      await expect.poll(() => editor.innerText()).toBe(before);
    });
  }
});
