import { startWithEditorPanel } from "./open-editor-panel";
import { skipGuide } from "./fixtures/guide";
import { NOTICE_TEMPLATE_VERSION } from "../../../src/components/student/obavijest/notice-fingerprint";
// ED-14 (NF2-P7, P2-10a): "Brzi izvor" looks a DOI or an ISBN up over the server, `sources.lookup.post`.
// Invented assignment, invented server: only the identifier leaves the browser, the form is filled and the
// student checks it before saving; not found, a refused identifier, an unavailable lookup and no network each
// say what to do next.
import { axe, hiddenFocus, setTheme } from "./a11y/check";
import { REVISION_ZERO_V3_JCS, REVISION_ZERO_V3_SHA256 } from "../../editor-core/src/document/document/revision-zero";

import { generatedDefaults } from "./fixtures/contract-api";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c14";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d14";
const PATH = `/aplikacija/student/radni-prostor/${ID}`;
const DOI = "10.1234/izmisljeno.2026.7";
const openWork = JSON.parse(generatedDefaults().operation("POST", "/api/v1/evidence/open")!.answer!.body!);

const notice = {
  assignmentId: ID, versionNo: 1, templateVersion: NOTICE_TEMPLATE_VERSION, title: "Ogledni esej o čitanju naglas",
  instructions: "Opišite ogledno čitanje.", workType: "essay", opensAt: "2025-11-02T08:00:00.000Z",
  dueAt: "2099-12-15T22:59:00.000Z", aiPolicy: "not_allowed", aiPurposes: [], evidenceProfile: "basic",
  wordMin: 500, wordMax: 1500, readAt: null, acknowledgedAt: "2025-11-03T09:20:00.000Z",
};

const article = {
  type: "article", title: "Ogledni članak o čitanju naglas",
  authors: [{ name: "Horvat, Ivana", family: "Horvat", given: "Ivana" }],
  year: 2021, journal: "Ogledni časopis", volume: "12", issue: "3", pages: "45-60",
};

type Reply = { status: number; json: unknown; wait?: Promise<void> };

async function server(page: Page, replies: Reply[]) {
  const bodies: unknown[] = [];
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "e".repeat(64), sessionTag: "f".repeat(64) }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: notice.title, dueAt: notice.dueAt, noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.route("**/api/v1/evidence/open", (route) => route.fulfill({
    json: {
      ...openWork, schemaVersion: 3, workSchemaVersion: 3, revisionZeroHash: REVISION_ZERO_V3_SHA256,
      documentHash: REVISION_ZERO_V3_SHA256, document: Buffer.from(REVISION_ZERO_V3_JCS, "utf8").toString("base64"),
    },
  }));
  await page.route("**/api/v1/evidence/commit", (route) => route.fulfill({ status: 503, json: { code: "unavailable" } }));
  // F4-V17-R01: this spec types into an empty work, so the assignment has no template skeleton here.
  await page.route(`**/api/v1/student/assignments/${ID}/template/v2`, (route) => route.fulfill({ status: 404, json: { code: "not_found" } }));
  await page.route(`**/api/v1/student/assignments/${ID}/notice`, (route) => route.fulfill({ json: notice }));
  await page.route("**/api/v1/sources/lookup", async (route) => {
    bodies.push(route.request().postDataJSON());
    const reply = replies.shift() ?? { status: 200, json: { source: null } };
    await reply.wait;
    await route.fulfill({ status: reply.status, json: reply.json });
  });
  return bodies;
}

async function openQuick(page: Page, replies: Reply[] = []) {
  const bodies = await server(page, replies);
  await page.goto(PATH);
  const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  await sheet.click();
  await page.keyboard.insertText("@");
  await expect(page.getByRole("option", { name: /Dodaj novi izvor/ })).toBeVisible();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Novi izvor" });
  await expect(dialog).toBeVisible();
  return { dialog, bodies };
}

for (const { width, theme } of [{ width: 1280, theme: "dark" as const }, { width: 390, theme: "light" as const }]) {
  test.describe(`ED-14 Brzi izvor ${width} px, ${theme}`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("a DOI fills the form from the server; only the identifier is sent", async ({ page }, info) => {
      const { dialog, bodies } = await openQuick(page, [{ status: 200, json: { source: article } }]);
      await setTheme(page, theme);
      await expect(dialog.getByText("Ako katalog ne odgovori, podatke upišite ručno.", { exact: false })).toBeVisible();
      const field = dialog.getByLabel("DOI, ISBN ili naslov");
      const title = dialog.getByRole("textbox", { name: "Naslov", exact: true });
      await expect(title).toBeVisible();
      await expect(dialog.getByRole("dialog")).toHaveCount(0);
      await field.fill(`https://doi.org/${DOI}`);
      await field.press("Enter");
      await expect(page.getByRole("status").filter({ hasText: "Podaci su dohvaćeni. Provjerite ih prije spremanja." })).toBeAttached();
      expect(bodies).toEqual([{ kind: "doi", identifier: DOI }]);
      await expect(title).toHaveValue(article.title);
      await expect(dialog.getByLabel("Časopis")).toHaveValue(article.journal);
      await axe(page, info, `quick-source-found-${width}-${theme}`);
      expect(await hiddenFocus(page)).toEqual([]);
      await dialog.getByRole("button", { name: "Dodaj i citiraj" }).click();
      await expect(dialog).toHaveCount(0);
      await expect(page.locator(".ProseMirror [data-citation]")).toHaveCount(1);
    });

    test("not found, refused, unavailable and offline each say what to do", async ({ page, context }, info) => {
      const { dialog, bodies } = await openQuick(page, [
        { status: 200, json: { source: null } },
        { status: 422, json: { error: "invalid_input" } },
        { status: 503, json: { error: "unavailable" } },
      ]);
      await setTheme(page, theme);
      const field = dialog.getByLabel("DOI, ISBN ili naslov");
      const look = dialog.getByRole("button", { name: "Dohvati podatke" });
      const title = dialog.getByRole("textbox", { name: "Naslov", exact: true });

      await title.fill("Ogledni rukopis");
      await field.fill("978-0-306-40615-7");
      await look.click();
      await expect(dialog.getByText("Izvor nije pronađen, unesite ga ručno.")).toBeVisible();
      expect(bodies.at(-1)).toEqual({ kind: "isbn", identifier: "9780306406157" });

      await look.click();
      await expect(dialog.getByText("Upišite DOI (npr. 10.1234/…) ili ISBN.")).toBeVisible();

      await look.click();
      await expect(dialog.getByText("Dohvat podataka trenutačno nije dostupan. Izvor možete unijeti ručno.")).toBeVisible();
      await axe(page, info, `quick-source-unavailable-${width}-${theme}`);

      // Two characters are neither an identifier nor a title long enough to search for.
      await field.fill("ab");
      await look.click();
      await expect(dialog.getByText("Upišite DOI (npr. 10.1234/…) ili ISBN.")).toBeVisible();
      expect(bodies).toHaveLength(3);

      await context.setOffline(true);
      await field.fill(DOI);
      await look.click();
      await expect(dialog.getByText("Dohvat traži vezu s mrežom. Izvor možete unijeti ručno.")).toBeVisible();
      expect(bodies).toHaveLength(3);
      await context.setOffline(false);

      await expect(title).toHaveValue("Ogledni rukopis");
      await dialog.getByRole("button", { name: "Odustani" }).click();
      await expect(dialog).toHaveCount(0);
    });
  });
}

// One page with the DOI in its text; no title, so the DOI is the one thing found.
function inventedPdf() {
  const text = `BT /F1 12 Tf 40 700 Td (doi: ${DOI} ) Tj ET`;
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${text.length}>>stream\n${text}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((body, index) => {
    const at = pdf.length;
    pdf += `${index + 1} 0 obj${body}endobj\n`;
    return at;
  });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("")}`;
  return `${pdf}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
}

for (const { width, theme } of [{ width: 1440, theme: "light" }, { width: 1440, theme: "dark" }, { width: 390, theme: "light" }, { width: 390, theme: "dark" }] as const) {
  test(`ED-POB-109: a PDF dropped on the literature becomes a source with the file, ${width} ${theme}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const bodies = await server(page, [{ status: 200, json: { source: article } }]);
    await startWithEditorPanel(page);
    await page.goto(PATH);
    await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await setTheme(page, theme);
    await page.getByRole("tab", { name: "Izvori" }).or(page.getByRole("button", { name: "Izvori", exact: true })).first().click();

    const data = await page.evaluateHandle((bytes) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], "ogledni-citanje.pdf", { type: "application/pdf" }));
      return transfer;
    }, inventedPdf());
    // A control of the list itself, far from the closed row of the PDF.
    const list = page.getByRole("button", { name: "Cijeli rad" });
    await list.dispatchEvent("dragover", { dataTransfer: data });
    await list.dispatchEvent("drop", { dataTransfer: data });
    const use = page.getByRole("button", { name: `Preuzmi DOI u obrazac ${DOI}` });
    await expect(use).toBeInViewport();
    expect(bodies).toEqual([]);
    await page.screenshot({ path: info.outputPath(`ispusten-${width}-${theme}.png`) });

    await use.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Novi izvor" });
    await expect(dialog.getByRole("checkbox", { name: /ogledni-citanje\.pdf/ })).toBeChecked();
    await dialog.getByRole("button", { name: "Dohvati podatke" }).click();
    await expect(dialog.getByRole("textbox", { name: "Naslov", exact: true })).toHaveValue(article.title);
    expect(bodies).toEqual([{ kind: "doi", identifier: DOI }]);
    await dialog.getByRole("button", { name: "Dodaj izvor", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("Izvor je dodan. PDF je u detaljima izvora", { exact: false })).toBeAttached();
    await page.screenshot({ path: info.outputPath(`izvor-${width}-${theme}.png`) });
  });
}

test("keyboard only: Tab reaches the field and the lookup, Enter looks up", async ({ page }) => {
  const { dialog, bodies } = await openQuick(page, [{ status: 200, json: { source: article } }]);
  const field = dialog.getByLabel("DOI, ISBN ili naslov");
  await field.focus();
  await page.keyboard.insertText(DOI);
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Dohvati podatke" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "Podaci su dohvaćeni." })).toBeAttached();
  expect(bodies).toEqual([{ kind: "doi", identifier: DOI }]);
});

test("editing the identifier while a lookup is pending allows a fresh lookup and ignores the earlier result", async ({ page }) => {
  let releaseEarlier!: () => void;
  const earlier = new Promise<void>((release) => { releaseEarlier = release; });
  const replacement = { ...article, title: "Drugi ogledni članak" };
  const { dialog, bodies } = await openQuick(page, [
    { status: 200, json: { source: article }, wait: earlier },
    { status: 200, json: { source: replacement } },
  ]);
  const field = dialog.getByLabel("DOI, ISBN ili naslov");
  const lookup = dialog.getByRole("button", { name: "Dohvati podatke" });
  const title = dialog.getByRole("textbox", { name: "Naslov", exact: true });
  const firstResponse = page.waitForResponse((response) => response.url().endsWith("/api/v1/sources/lookup") &&
    response.request().postDataJSON().identifier === DOI);
  try {
    await field.fill(DOI);
    // Enter and not the button: the entry is also looked up by itself, and the button would then already be off.
    await field.press("Enter");
    await expect.poll(() => bodies.length).toBe(1);
    await expect(lookup).toBeDisabled();
    await expect(field).toBeEditable();
    await field.fill(`${DOI}.drugi`);
    await field.press("Enter");
    await expect(title).toHaveValue(replacement.title);
  } finally {
    releaseEarlier();
  }
  await (await firstResponse).finished();
  await page.keyboard.press("Tab");
  await expect(title).toHaveValue(replacement.title);
  expect(bodies).toEqual([{ kind: "doi", identifier: DOI }, { kind: "doi", identifier: `${DOI}.drugi` }]);
});

test("ED-POB-105: a DOI is looked up without the button, a whole reference is read without a request", async ({ page }) => {
  const { dialog, bodies } = await openQuick(page, [{ status: 200, json: { source: article } }]);
  const field = dialog.getByLabel("DOI, ISBN ili naslov");
  const title = dialog.getByRole("textbox", { name: "Naslov", exact: true });
  await field.pressSequentially(DOI);
  await expect(title).toHaveValue(article.title);
  expect(bodies).toEqual([{ kind: "doi", identifier: DOI }]);
  await field.fill("Babić, M. (2019). Ogledna knjiga o tlu. Zagreb: Ogledna naklada.");
  await expect(title).toHaveValue("Ogledna knjiga o tlu");
  await expect(dialog.getByLabel("Nakladnik")).toHaveValue("Ogledna naklada");
  expect(bodies).toHaveLength(1);
  await dialog.getByRole("button", { name: "Dodaj i citiraj" }).click();
  await expect(page.locator(".ProseMirror [data-citation]")).toHaveCount(1);
});

test("ED-POB-106: a source added without a citation takes its place in the list, marked, and the place is said", async ({ page }) => {
  const { dialog } = await openQuick(page);
  const field = dialog.getByLabel("DOI, ISBN ili naslov");
  await field.fill("Babić, M. (2019). Ogledna knjiga o tlu. Zagreb: Ogledna naklada.");
  await expect(dialog.getByRole("textbox", { name: "Naslov", exact: true })).toHaveValue("Ogledna knjiga o tlu");
  await dialog.getByRole("button", { name: "Samo u literaturu" }).click();
  const entry = page.locator("#bib p").filter({ hasText: "Ogledna knjiga o tlu" });
  await expect(entry).toHaveAttribute("data-uncited", "true");
  await expect(entry).toHaveAttribute("data-placed", "true");
  await expect(entry).toContainText("nije naveden u tekstu, ne ide u izvoz");
  await expect(page.getByText("Izvor je dodan u literaturu, 1. od 1.")).toBeVisible();
  // The mark goes by itself, and paper never shows a source that is not cited.
  await expect(entry).not.toHaveAttribute("data-placed", "true", { timeout: 10_000 });
  await page.emulateMedia({ media: "print" });
  await expect(entry).toBeHidden();
});

test("at 400 px the three actions fit on one row with mobile touch targets", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 900 });
  const { dialog } = await openQuick(page);
  const buttons = ["Odustani", "Samo u literaturu", "Dodaj i citiraj"];
  const positions = await Promise.all(buttons.map(name => dialog.getByRole("button", { name, exact: true }).boundingBox()));
  for (const position of positions) {
    expect(position!.height).toBeGreaterThanOrEqual(44);
    expect(position!.y).toBeCloseTo(positions[0]!.y, 0);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(400);
});

test("manual entry saves to the bibliography without inserting a citation", async ({ page }) => {
  const { dialog, bodies } = await openQuick(page);
  const save = dialog.getByRole("button", { name: "Samo u literaturu" });
  await save.click();
  await expect(dialog.getByLabel("Prezime")).toBeFocused();
  await dialog.getByLabel("Prezime").fill("Horvat");
  await dialog.getByLabel("Ime", { exact: true }).fill("Ivana");
  await dialog.getByLabel("Godina izdanja").fill("2024");
  await dialog.getByLabel("Naslov", { exact: true }).fill("Ogledna knjiga");
  await dialog.getByLabel("Mjesto izdanja").fill("Zagreb");
  await dialog.getByLabel("Nakladnik").fill("Ogledni nakladnik");
  await dialog.getByRole("button", { name: "Dodaj autora" }).click();
  const secondAuthor = dialog.getByRole("group", { name: "Autor 2", exact: true });
  await secondAuthor.getByLabel("Vrsta autora").selectOption("organization");
  await secondAuthor.getByLabel("Naziv organizacije").fill("Ogledna organizacija");
  await secondAuthor.getByLabel("Kratica").fill("IZO");
  await secondAuthor.getByRole("button", { name: "Ukloni – Autor 2" }).click();
  await expect(secondAuthor).toHaveCount(0);
  await save.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".ProseMirror [data-citation]")).toHaveCount(0);
  await page.keyboard.insertText("@");
  await expect(page.getByRole("option", { name: "Horvat (2024) Ogledna knjiga", exact: true })).toBeVisible();
  expect(bodies).toEqual([]);
});

test("scanning a photo selects the ISBN and calls the existing lookup", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, "BarcodeDetector", { value: class {
      async detect(image: Blob) {
        return image.type === "image/png" ? [{ rawValue: "9780306406157" }] : [];
      }
    } });
  });
  const { dialog, bodies } = await openQuick(page, [{
    status: 200,
    json: { source: { ...article, type: "book", title: "Ogledna skenirana knjiga" } },
  }]);
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Skeniraj crtični kod" }).click();
  await (await chooser).setFiles({ name: "isbn.png", mimeType: "image/png", buffer: Buffer.from("synthetic photo") });
  await expect(dialog.getByLabel("DOI, ISBN ili naslov")).toHaveValue("9780306406157");
  await expect(dialog.getByLabel("Naslov", { exact: true })).toHaveValue("Ogledna skenirana knjiga");
  expect(bodies).toEqual([{ kind: "isbn", identifier: "9780306406157" }]);
});

test("a browser without barcode detection keeps the manual form available", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, "BarcodeDetector", { value: undefined });
  });
  const { dialog, bodies } = await openQuick(page);
  await dialog.getByRole("button", { name: "Skeniraj crtični kod" }).click();
  await expect(dialog.getByRole("status")).toHaveText(/Upišite ISBN s poleđine knjige/);
  await expect(dialog.getByLabel("Naslov", { exact: true })).toBeEditable();
  expect(bodies).toEqual([]);
});

test.describe("Writing after a touch citation", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("touch citation fields keep a readable size when focus moves from search to page", async ({ page }) => {
    const { dialog } = await openQuick(page, [{ status: 200, json: { source: article } }]);
    const field = dialog.getByLabel("DOI, ISBN ili naslov");
    await field.fill(DOI);
    await field.press("Enter");
    await expect(dialog.getByRole("textbox", { name: "Naslov", exact: true })).toHaveValue(article.title);
    await dialog.getByRole("button", { name: "Dodaj i citiraj" }).tap();
    const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(editor.locator("[data-citation]")).toHaveCount(1);
    await editor.focus();
    await page.keyboard.press("Control+End");
    await page.locator("[data-student-dock]").getByRole("button", { name: "Umetni navod" }).tap();
    const form = page.getByRole("dialog", { name: "Umetni navod" });
    const smallestFont = () => form.locator("form input").evaluateAll(inputs =>
      Math.min(...inputs.map(input => parseFloat(getComputedStyle(input).fontSize))));
    await expect(form.getByRole("searchbox", { name: "Traži među izvorima" })).toBeFocused();
    expect(await smallestFont()).toBeGreaterThanOrEqual(16);
    await form.getByRole("button", { name: /Horvat/ }).first().tap();
    const locator = form.getByRole("textbox", { name: "Stranica ili raspon (neobvezno)", exact: true });
    await expect(locator).toBeFocused();
    expect(await smallestFont()).toBeGreaterThanOrEqual(16);
    await locator.fill("47");
    await expect(form.locator("[data-cite-preview]")).toHaveValue(/Horvat.*47/);
    await form.getByRole("button", { name: "Umetni", exact: true }).tap();
    await expect(editor.locator('[data-citation][data-locator="47"]')).toHaveCount(1);
  });

  test("the cited line stays above the keyboard controls when the visual viewport moves", async ({ page }) => {
    const { dialog } = await openQuick(page, [{ status: 200, json: { source: article } }]);
    const field = dialog.getByLabel("DOI, ISBN ili naslov");
    await field.fill(DOI);
    await field.press("Enter");
    await expect(dialog.getByRole("textbox", { name: "Naslov", exact: true })).toHaveValue(article.title);
    await dialog.getByRole("button", { name: "Dodaj i citiraj" }).tap();
    const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
    const citation = editor.locator("[data-citation]");
    await expect(citation).toHaveCount(1);
    await editor.focus();
    await page.evaluate(() => {
      const view = window.visualViewport!;
      Object.defineProperty(view, "height", { configurable: true, value: 370 });
      Object.defineProperty(view, "offsetTop", { configurable: true, value: 60 });
      view.dispatchEvent(new Event("resize"));
    });
    const key = page.getByRole("button", { name: "Spusti tipkovnicu" });
    await expect(key).toBeVisible();
    const lineVisible = async () => {
      const line = await citation.boundingBox();
      const button = await key.boundingBox();
      const stage = await page.locator("[data-work-scroll]").first().boundingBox();
      return !!(line && button && stage && line.y >= stage.y && line.y + line.height <= button.y &&
        button.y + button.height <= 430);
    };
    await expect.poll(lineVisible).toBe(true);
    // Simulate content arriving above the editor after the keyboard has settled.
    await editor.evaluate(element => { element.style.marginTop = "450px"; });
    await expect.poll(lineVisible).toBe(true);
  });
});
