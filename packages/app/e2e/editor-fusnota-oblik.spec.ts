// ED-POB-38: a work whose footnote holds formatted text and a citation (document v4, `content`) opens in the editor. The
// note reads whole, its formatted field takes a citation from the list of sources, removing it is one undo, and the replay shows it as well.
// Every value is invented; evidence/open is answered as in editor-fusnota-ponisti.spec.ts. SNIMKE=<folder> saves pictures.
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";

import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { serveReplay } from "./fixtures/replay-annotations";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const SOURCE = { id: "abababab-abab-4bab-8bab-000000000001", type: "book", authors: [{ kind: "person", family: "Primjerić", given: "Ana" }], year: 2021, title: "Ogledni gradski potoci", place: "Zagreb", publisher: "Ogledna naklada" };
const run = (text: string, marks: unknown[] = []) => ({ type: "text", text, marks });
const NOTE = {
  text: "Usporedi , gdje je korito zatvoreno i ponovno otvoreno. Oznake H2O i m2.",
  content: [
    run("Usporedi "), { type: "citation", sourceId: SOURCE.id, locator: "14" }, run(", gdje je korito "), run("zatvoreno", ["bold"]), run(" i "),
    run("ponovno otvoreno", ["italic"]), run(". Oznake H"), run("2", ["sub"]), run("O i m"), run("2", ["sup"]), run("."),
  ],
};
const READS = "Usporedi [Primjerić 2021, 14], gdje je korito zatvoreno i ponovno otvoreno. Oznake H2O i m2.";
const jcs = canonicalizeJcs({
  ...structuredClone(FIXTURE_V4), sources: [SOURCE],
  nodes: [{ type: "paragraph", id: "cdcdcdcd-cdcd-4dcd-8dcd-000000000001", children: [run("Potoci su u gradu često pod zemljom."), { type: "footnote", ...NOTE }, run(" Neki se danas ponovno otvaraju.")] }],
} as never);
const SHOTS = process.env.SNIMKE;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

async function openWork(page: Page) {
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
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
}

for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  for (const theme of ["dark", "light"] as const) {
    test(`a formatted footnote is read whole and taken out in one undo, ${width}px ${theme}`, async ({ page }, info) => {
      await page.setViewportSize({ width, height });
      await openWork(page);
      await setTheme(page, theme);
      const mark = page.locator('.ProseMirror[contenteditable="true"] [data-footnote]');
      await mark.click();
      const note = page.getByRole("dialog", { name: /^Fusnota/u });
      await expect(note).toContainText(READS);
      await expect(note.locator("sub", { hasText: "2" })).toBeVisible();
      await expect(note.locator("sup", { hasText: "2" })).toBeVisible();
      await expect(note.locator("strong", { hasText: "zatvoreno" })).toBeVisible();
      await expect(note.locator("em", { hasText: "ponovno otvoreno" })).toBeVisible();
      await expect(note.getByRole("textbox")).toHaveCount(0);
      await axe(page, info, `fusnota-oblik-${width}-${theme}`);
      await shot(page, `uredivac-${width}-${theme}`);

      await note.getByRole("button", { name: "Uredi", exact: true }).click();
      const field = note.getByRole("textbox", { name: "Tekst fusnote" });
      await expect(field.locator('[data-atom="citation"]')).toHaveText("[Primjerić 2021, 14]");
      await note.getByRole("button", { name: "Navod", exact: true }).click();
      await note.getByLabel("Izvor").selectOption(SOURCE.id);
      await note.getByLabel("Stranica (neobavezno)").fill("22");
      await note.getByRole("button", { name: "Umetni navod" }).click();
      await expect(field.locator('[data-atom="citation"]')).toHaveCount(2);
      await axe(page, info, `fusnota-navod-${width}-${theme}`);
      await shot(page, `pisanje-${width}-${theme}`);
      await note.getByRole("button", { name: "Odustani" }).click();
      await mark.click();

      await note.getByRole("button", { name: "Ukloni" }).click();
      await expect(mark).toHaveCount(0);
      await page.locator('.ProseMirror[contenteditable="true"]').first().focus();
      await page.keyboard.press("Control+z");
      await expect(mark).toHaveCount(1);
      await mark.click();
      await expect(note).toContainText(READS);
    });

    test(`the teacher's replay shows a formatted footnote, ${width}px ${theme}`, async ({ page }, info) => {
      const b = await buildRecordV4([[
        (s) => s.tr.setDocAttribute("sources", [SOURCE]),
        (s) => s.tr.insertText("Potoci su u gradu često pod zemljom.", 1),
        (s) => s.tr.insert(37, s.schema.nodes.footnote!.create(NOTE)),
      ]]);
      const { path } = await serveReplay(page, "teacher", { workId: V4_DOCUMENT_ID, total: 3,
        record: { startDocument: V4_START_JCS, segments: b.segments, head: b.head, resumeDocuments: {} } });
      await page.setViewportSize({ width, height });
      await page.goto(path + "?promjena=3");
      await setTheme(page, theme);
      const player = page.locator("[data-rp-window]");
      const sheet = player.getByRole("document");
      await expect(sheet).toContainText(READS);
      await player.getByLabel("Položaj u zapisu").press("ArrowLeft");
      await expect(sheet).not.toContainText("Usporedi");
      await player.getByLabel("Položaj u zapisu").press("ArrowRight");
      await expect(sheet).toContainText(READS);
      const notes = sheet.locator("[data-sheet-footnotes]");
      await expect(notes.locator("sub", { hasText: "2" })).toBeVisible();
      await expect(notes.locator("sup", { hasText: "2" })).toBeVisible();
      await expect(notes.locator("strong", { hasText: "zatvoreno" })).toBeVisible();
      await notes.scrollIntoViewIfNeeded();
      await axe(page, info, `fusnota-oblik-reprodukcija-${width}-${theme}`);
      await shot(page, `reprodukcija-${width}-${theme}`);
    });
  }
}
