// ED-POB-106: "Izvoz rada" offers the sources nothing cites, for this one Word file or PDF. Nothing is ticked at the
// start, nothing ticked asks the routes as before, and a refusal is said in words. The work and its sources are invented.
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";

import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { pickAllTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";
import { fixturePdf } from "../src/host/editor/export/large-format-pdf.fixture";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const sid = (n: number) => `abababab-abab-4bab-8bab-00000000000${n}`;
const by = (family: string, given: string) => [{ kind: "person", family, given }];
const SOURCES = [
  { id: sid(1), type: "book", authors: by("Primjerić", "Ana"), year: 2021, title: "Ogledni gradski potoci", place: "Zagreb", publisher: "Ogledna naklada" },
  { id: sid(2), type: "article", authors: by("Uzorković", "Borna"), year: 2019, title: "Ogledno otvaranje korita", journal: "Ogledni časopis", volume: "4", issue: "2", pages: "11-29" },
  { id: sid(3), type: "book", authors: by("Probnić", "Dora"), year: 2023, title: "Ogledni boravak uz vodu", place: "Rijeka", publisher: "Ogledni zavod" },
];
const jcs = canonicalizeJcs({ ...structuredClone(FIXTURE_V4), sources: SOURCES } as unknown as Parameters<typeof canonicalizeJcs>[0]);
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const SHOTS = process.env.SNIMKE;

async function openWork(page: Page, refusePdf = false) {
  const fake = generatedServer("puno");
  const asked: string[] = [];
  const pdf = Buffer.from("%PDF-1.7\n%%EOF\n");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (/\/works\/[^/]+\/versions$/u.test(url.pathname)) {
      return route.fulfill({ json: { versions: [{ kind: "checkpoint", revision: 42, savedMinute: "2026-11-25T10:00:00.000Z" }], nextBeforeRevision: null } });
    }
    if (url.pathname.includes("/export")) {
      asked.push(url.pathname.replace(/\/(works|assignments)\/[^/]+/gu, "/$1/:id") + url.search);
      if (url.pathname.includes("/export/pdf")) {
        return refusePdf ? route.fulfill({ status: 422, json: {} }) : route.fulfill({ json: {
          filename: "rad.pdf", format: "pdf", pdfBase64: pdf.toString("base64"), outputSha256: createHash("sha256").update(pdf).digest("hex"),
        } });
      }
      return route.fulfill({ contentType: DOCX, body: Buffer.from("PK ogledni dokument"), headers: { "X-Export-Snapshot-Sha256": "a".repeat(64) } });
    }
    const response = fake.answer("student", request.method(), url.pathname, request.postData());
    if (response === "hang") return;
    if (url.pathname !== "/api/v1/evidence/open") return route.fulfill(response);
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
  return asked;
}

const exportWindow = (page: Page) => page.getByRole("dialog", { name: "Izvoz rada", exact: true });
const rowOf = (page: Page, name: RegExp) => exportWindow(page).getByRole("button", { name });
async function openExport(page: Page) {
  await pickAllTool(page, /^Izvoz rada\b/u);
  await expect(exportWindow(page)).toBeVisible();
}
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  for (const theme of ["dark", "light"] as const) {
    test(`uncited sources go into this Word file only when ticked, ${width}px ${theme}`, async ({ page }, info) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height });
      const asked = await openWork(page);
      await setTheme(page, theme);
      await openExport(page);
      const boxes = exportWindow(page).getByRole("checkbox");
      await expect(boxes).toHaveCount(3);
      for (const box of await boxes.all()) await expect(box).not.toBeChecked();
      await expect(exportWindow(page).getByRole("heading", { name: "Izvori koje niste naveli u tekstu" })).toBeVisible();
      await expect(rowOf(page, /^Word dokument/u)).toContainText("Bez dodatnih izvora");
      await axe(page, info, `izvoz-nenavedeni-${width}-${theme}`);
      await shot(page, `izbornik-${width}-${theme}`);

      await boxes.first().focus();
      await page.keyboard.press("Space");
      await expect(boxes.first()).toBeChecked();
      await expect(rowOf(page, /^Word dokument/u)).toContainText("S 1 dodatnim izvorom");
      await expect(rowOf(page, /^Ispis i PDF/u)).toContainText("S 1 dodatnim izvorom");
      await expect(rowOf(page, /^Običan tekst/u)).toContainText("Bez dodatnih izvora");
      // The box stands at the heading's left edge.
      const left = async (of: ReturnType<typeof exportWindow>) => (await of.boundingBox())!.x;
      expect(Math.abs(await left(boxes.first()) - await left(exportWindow(page).getByRole("heading", { level: 3 })))).toBeLessThan(1);
      // Shown without the keyboard's focus ring.
      await boxes.first().blur();
      await shot(page, `odabir-${width}-${theme}`);
      await rowOf(page, /^Word dokument/u).focus();

      const download = page.waitForEvent("download");
      await rowOf(page, /^Word dokument/u).press("Enter");
      await download;
      expect(asked.at(-1)).toBe(`/api/v1/works/:id/export/with-uncited?uncited=${sid(1)}&versionId=42`);
    });
  }
}

test.describe("the other ways", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("nothing ticked asks as before; all ticked asks for all, and the PDF takes it too", async ({ page }) => {
    const asked = await openWork(page);
    await openExport(page);
    const first = page.waitForEvent("download");
    await rowOf(page, /^Word dokument/u).click();
    await first;
    expect(asked.at(-1)).toBe("/api/v1/works/:id/export?format=docx&versionId=42");

    await openExport(page);
    for (const box of await exportWindow(page).getByRole("checkbox").all()) {
      await expect(box).not.toBeChecked();
      await box.check();
    }
    await rowOf(page, /^Ispis i PDF/u).click();
    const preview = page.getByRole("dialog", { name: "Pregled ispisa" });
    await expect(preview).toContainText("Dodatni izvori ulaze u PDF koji preuzimate i u Word");
    const pdf = page.waitForEvent("download");
    await preview.getByRole("button", { name: "Preuzmi PDF" }).click();
    await pdf;
    expect(asked.at(-1)).toBe("/api/v1/assignments/:id/works/:id/export/pdf/with-uncited?uncited=all");
  });

  // TEH-117: the drawing is checked on the device; nothing of it goes to the server.
  for (const [width, theme] of [[1440, "light"], [820, "dark"], [390, "light"]] as const) {
    test(`an A3 drawing is checked before printing, ${width}px ${theme}`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      const asked = await openWork(page);
      await setTheme(page, theme);
      await openExport(page);
      await rowOf(page, /^Ispis i PDF/u).click();
      const preview = page.getByRole("dialog", { name: "Pregled ispisa" });
      await preview.getByText("Provjera crteža A3 i A2").click();
      const before = asked.length;
      // A3 across, with a hairline near the left edge of the sheet.
      await preview.getByLabel("PDF crteža").setInputFiles({ name: "nacrt.pdf", mimeType: "application/pdf",
        buffer: Buffer.from(fixturePdf(420, 297, "0 G 0 w 10 100 m 600 100 l S")) });
      await expect(preview.locator('[data-check="lines"] td')).toHaveText("1");
      await expect(preview.locator('[data-check="margins"] td')).toHaveText("1");
      await expect(preview.locator('[data-check="fonts"] td')).toHaveText("u redu");
      await expect(preview).toContainText("71 % veličine");
      expect(asked).toHaveLength(before);
      await axe(page, info, `tisak-veliki-${width}-${theme}`);
      await preview.locator('[data-check="fonts"]').scrollIntoViewIfNeeded();
      await shot(page, `tisak-${width}-${theme}`);
    });
  }

  for (const [width, height] of [[390, 844], [1440, 900]] as const) {
    for (const theme of ["dark", "light"] as const) {
      test(`a refused source is said in words, ${width}px ${theme}`, async ({ page }, info) => {
        await page.setViewportSize({ width, height });
        await openWork(page, true);
        await setTheme(page, theme);
        await openExport(page);
        await exportWindow(page).getByRole("checkbox").first().check();
        await rowOf(page, /^Ispis i PDF/u).click();
        const preview = page.getByRole("dialog", { name: "Pregled ispisa" });
        await preview.getByRole("button", { name: "Preuzmi PDF" }).click();
        await expect(preview.getByRole("alert").filter({ hasText: "još nije u radu" })).toBeVisible();
        await axe(page, info, `izvoz-nenavedeni-greska-${width}-${theme}`);
        await shot(page, `greska-${width}-${theme}`);
      });
    }
  }
});
