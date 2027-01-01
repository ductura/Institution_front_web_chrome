// ED-CIJELI (prototype `#bib`, `#fnlist`): "Literatura" stands on the sheet under the text, outside the text itself
// (nothing there is editable or stored), and in the footnote system the notes stand under the text too. Both are drawn
// from the document each time. Invented assignment, invented server.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";
import { me } from "./fixtures/me";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
// As in editor-cross-reference.spec.ts: no attachment is fetched, headings sit at level 2.
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "heading") node.level = 2;
  if (node.type === "image") {
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
}
const V4_JCS = canonicalizeJcs(manuscript);

const ID = "4d5e6f7a-8b9c-4dad-9e1f-2a3b4c5d6e83";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d83";
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function server(page: Page, citationStyle?: string) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "e".repeat(64), sessionTag: "f".repeat(64) }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o starim mlinovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  if (citationStyle !== undefined) {
    await page.route("**/api/v1/student/assignments/*/text-check-config", (route) => route.fulfill({ json: { enabledCheckIds: [], lektaProfileId: null, citationStyle } }));
    // The work names the same style: the editor reads the style of the work before this field.
    await page.route("**/api/v1/works/*/citation-style", (route) => route.fulfill({ json: { id: null, family: citationStyle, confirmed: true } }));
  }
}

async function open(page: Page) {
  await page.goto(PATH);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

test.use({ viewport: { width: 1440, height: 900 } });

test("Literatura stands on the sheet under the text, outside the editable text", async ({ page }) => {
  await server(page);
  const editor = await open(page);
  const bib = page.locator("#bib");
  await bib.scrollIntoViewIfNeeded();
  await expect(bib).toBeVisible();
  await expect(bib).toHaveAttribute("data-sheet-bibliography", "");
  await expect(bib.getByRole("heading", { name: "Literatura" })).toBeVisible();
  // Not part of the text: nothing of it is inside the editor, and it cannot be typed into.
  await expect(editor.locator("#bib")).toHaveCount(0);
  expect(await bib.evaluate((element) => element.closest('[contenteditable="true"]') === null)).toBe(true);
  // Under the text: it begins below the last line of the editor.
  const text = await editor.boundingBox();
  const list = await bib.boundingBox();
  expect(list!.y).toBeGreaterThanOrEqual(text!.y + text!.height - 1);
  // With nothing cited the list says that it builds itself.
  await expect(bib).toContainText("Popis se slaže sam iz navoda u tekstu.");
});

test("in the footnote system the notes stand under the text, above Literatura", async ({ page }) => {
  // Umetni → Fusnota needs a confirmed schema v3 or newer, so this one opens the v4 work of the "puno" server (its notes are listed from v4 too).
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
      documentHash: createHash("sha256").update(V4_JCS).digest("hex"),
      document: Buffer.from(V4_JCS).toString("base64"),
    } });
  });
  await page.route("**/api/v1/student/assignments/*/text-check-config", (route) => route.fulfill({ json: { enabledCheckIds: [], lektaProfileId: null, citationStyle: "fusnote" } }));
  await page.route("**/api/v1/works/*/citation-style", (route) => route.fulfill({ json: { id: null, family: "fusnote", confirmed: true } }));
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await expect(page.locator("#fnlist")).toHaveCount(0);

  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.insertText(" Sintetična rečenica");
  await page.locator('[data-editor-chrome] button[data-tool="insert"]').click();
  await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Fusnota/u }).click();
  const dialog = page.getByRole("dialog", { name: "Fusnota" });
  await dialog.getByLabel("Tekst fusnote").fill("Ogledna napomena uz rečenicu.");
  await dialog.getByRole("button", { name: "Umetni" }).click();
  await expect(dialog).toHaveCount(0);

  const notes = page.locator("#fnlist");
  await notes.scrollIntoViewIfNeeded();
  await expect(notes).toBeVisible();
  await expect(notes).toHaveAttribute("role", "group");
  await expect(notes).toHaveAccessibleName("Bilješke");
  await expect(notes).toContainText("Ogledna napomena uz rečenicu.");
  expect(await notes.evaluate((element) => element.closest('[contenteditable="true"]') === null)).toBe(true);
  const text = await editor.boundingBox();
  const notesBox = await notes.boundingBox();
  const bibBox = await page.locator("#bib").boundingBox();
  expect(notesBox!.y).toBeGreaterThanOrEqual(text!.y + text!.height - 1);
  expect(bibBox!.y).toBeGreaterThanOrEqual(notesBox!.y + notesBox!.height - 1);
});

// ED-STUD-LITERATURA-PISMO: in the sample "Literatura" is an ordinary chapter of the work, so its entries read as the
// paragraphs above them and its title as a chapter title: on the sheet in one piece, on the phone and on A4 pages.
const SOURCE = "c0c0c0c0-0000-4000-8000-000000000001";
const node = (n: number) => `b0b0b0b0-0000-4000-8000-${String(n).padStart(12, "0")}`;
const plain = (text: string) => ({ type: "text", text, marks: [] });
const CITED_JCS = canonicalizeJcs({
  schemaVersion: 4,
  sources: [{ id: SOURCE, type: "book", authors: [{ kind: "person", family: "Horvat", given: "Ivana" }], year: 2024,
    title: "Ogledna knjiga o vrtovima", place: "Sintetični Grad", publisher: "Sintetični nakladnik" }],
  nodes: [
    { type: "heading", id: node(1), level: 2, children: [plain("Ogledno poglavlje")] },
    { type: "paragraph", id: node(2), children: [plain("Vrt je procvao "), { type: "citation", sourceId: SOURCE }, plain(".")] },
  ],
});

for (const { width, paged, reading } of [
  { width: 1440, paged: false }, { width: 390, paged: false }, { width: 1440, paged: true },
  { width: 1440, paged: false, reading: "relaxed" },
] as { width: number; paged: boolean; reading?: string }[]) {
  test(`Literatura has the type of the text at ${width}px, ${paged ? "A4 pages" : "one sheet"}${reading ? `, line height ${reading}` : ""}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript((view) => localStorage.setItem("ductura:editor:paged", view), paged ? "1" : "2");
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
        documentHash: createHash("sha256").update(CITED_JCS).digest("hex"),
        document: Buffer.from(CITED_JCS).toString("base64"),
      } });
    });
    await page.goto(`/aplikacija${work.path}`);
    const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(editor).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await expect(page.locator("main > .sheet[data-paged]")).toHaveCount(paged ? 1 : 0);
    if (reading) await page.evaluate((value) => { document.documentElement.dataset.readingLineHeight = value; }, reading);

    const entry = page.locator("#bib p").filter({ hasText: "Ogledna knjiga o vrtovima" });
    await expect(entry).toHaveCount(1);
    await entry.scrollIntoViewIfNeeded();
    const type = (locator: ReturnType<Page["locator"]>) => locator.evaluate((element) => {
      const { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing } = getComputedStyle(element);
      return { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing };
    });
    // Polled: the A4 page sets its sizes on the next layout pass.
    const same = async (a: ReturnType<Page["locator"]>, b: ReturnType<Page["locator"]>) =>
      expect(async () => expect(await type(a)).toEqual(await type(b))).toPass({ timeout: 10_000 });
    await same(entry, editor.locator("p").first());
    await same(page.locator("#bib h2"), editor.locator("h2").first());
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("literatura.png"), animations: "disabled", caret: "hide" });
  });
}