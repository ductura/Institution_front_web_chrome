// ED-POB-115: "Izvoz rada" offers this one Word file or PDF without the colors of the marker, only when the server has
// the choice. An older server has no box and no error. The work is the invented fixture, which has one marked word.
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

async function openWork(page: Page, has = true) {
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
      if (url.pathname.endsWith("/choice")) {
        if (!has) return route.fulfill({ status: 404, json: {} });
        if (url.searchParams.has("probe")) return route.fulfill({ status: 422, json: {} });
      }
      if (url.pathname.includes("/export/pdf")) {
        return route.fulfill({ json: {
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

const box = (page: Page) => exportWindow(page).getByRole("checkbox", { name: "Bez boja markera" });

for (const [width, height] of [[390, 844], [820, 1180], [1440, 900]] as const) {
  for (const theme of ["dark", "light"] as const) {
    test(`this Word file leaves out the marker colors when ticked, ${width}px ${theme}`, async ({ page }, info) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height });
      const asked = await openWork(page);
      await setTheme(page, theme);
      await openExport(page);
      await expect(box(page)).not.toBeChecked();
      await axe(page, info, `izvoz-markeri-${width}-${theme}`);
      await box(page).focus();
      await page.keyboard.press("Space");
      await expect(box(page)).toBeChecked();
      await shot(page, `izbornik-${width}-${theme}`);

      const download = page.waitForEvent("download");
      await rowOf(page, /^Word dokument/u).press("Enter");
      await download;
      expect(asked.at(-1)).toBe("/api/v1/works/:id/export/choice?highlights=none&versionId=42");
    });
  }
}

test.describe("the other ways", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("unticked asks as before; ticked reaches the PDF and is said in the preview", async ({ page }) => {
    const asked = await openWork(page);
    await openExport(page);
    await expect(box(page)).toBeVisible();
    const first = page.waitForEvent("download");
    await rowOf(page, /^Word dokument/u).click();
    await first;
    expect(asked.at(-1)).toBe("/api/v1/works/:id/export?format=docx&versionId=42");

    await openExport(page);
    await box(page).check();
    await rowOf(page, /^Ispis i PDF/u).click();
    const preview = page.getByRole("dialog", { name: "Pregled ispisa" });
    await expect(preview).toContainText("su bez boja markera");
    const pdf = page.waitForEvent("download");
    await preview.getByRole("button", { name: "Preuzmi PDF" }).click();
    await pdf;
    expect(asked.at(-1)).toBe("/api/v1/assignments/:id/works/:id/export/pdf/choice?highlights=none");
  });

  test("an older server has no box and says nothing", async ({ page }) => {
    const asked = await openWork(page, false);
    const answered = page.waitForResponse((response) => response.url().includes("/export/choice?probe=1"));
    await openExport(page);
    await answered;
    await expect(rowOf(page, /^Word dokument/u)).toBeVisible();
    await expect(box(page)).toHaveCount(0);
    await expect(exportWindow(page).getByRole("alert")).toHaveText("");
    // Only the two probes, this one and the caption lists' (ED-POB-129): nothing is exported.
    await expect.poll(() => [...asked].sort()).toEqual(["/api/v1/works/:id/export/choice?probe=1", "/api/v1/works/:id/export/with-lists?probe=1"]);
  });
});
