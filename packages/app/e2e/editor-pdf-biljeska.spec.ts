// The PDF reader in the order a reader works: pick the words, write the note, save. A click into the note drops the
// selection in a real browser, which jsdom does not show.
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { openInEditor } from "./fixtures/long-work";
import { id } from "./fixtures/teacher-submitted";
import { startWithEditorPanel } from "./open-editor-panel";
import { expect, test } from "./fixtures/test";

const SOURCE = { id: id(600), type: "book", authors: [{ kind: "person", family: "Oglednić", given: "Ivo" }], year: 2019, title: "Ogledna knjiga o vrtovima", place: "Zagreb", publisher: "Ogledna naklada" };
const DOCUMENT = Buffer.from(canonicalizeJcs({ schemaVersion: 4, sources: [SOURCE], nodes: [
  { type: "paragraph", id: id(1), children: [{ type: "text", text: "Vrt okuplja susjede.", marks: [] }] },
] }));
const LINE = "U malom vrtu uz rijeku raste mnogo divljih biljaka.";

// All objects are ASCII so string offsets are byte offsets in the cross-reference table.
function localPdf() {
  const data = `BT /F1 12 Tf 20 180 Td (${LINE}) Tj ET\n`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 450 250] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${data.length} >>\nstream\n${data}endstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return String(offset).padStart(10, "0") + " 00000 n \n";
  });
  const start = pdf.length;
  const count = objects.length + 1;
  pdf += `xref\n0 ${count}\n0000000000 65535 f \n${offsets.join("")}trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(pdf);
}

test.use({ viewport: { width: 1440, height: 900 } });

test("the quote picked before the note is written is the one that is saved", async ({ page }) => {
  await startWithEditorPanel(page);
  await openInEditor(page, DOCUMENT);
  const sent: Record<string, unknown>[] = [];
  await page.route("**/sources/*/notes", (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    sent.push(body);
    return route.fulfill({ status: 503, json: { error: "unavailable" } });
  });

  await page.getByRole("tab", { name: /^Izvori/u }).click();
  const reader = page.locator("details", { has: page.locator(":scope > summary", { hasText: "Čitač PDF-a" }) }).last();
  for (const name of ["Moje bilješke", "Odloženo", "Čitač PDF-a"]) await page.locator("summary", { hasText: name }).first().click();
  await reader.locator('input[type="file"]').setInputFiles({ name: "vrt.pdf", mimeType: "application/pdf", buffer: localPdf() });
  const run = reader.getByTestId("pdf-text-layer").locator("span").first();
  await expect(run).toContainText("U malom vrtu", { timeout: 20_000 });
  await run.scrollIntoViewIfNeeded();
  const box = (await run.boundingBox())!;
  await page.mouse.move(box.x + 1, box.y + box.height / 2);
  await page.mouse.down();
  // The page is wider than the side panel, so the drag ends well inside the part of the line that is shown.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();

  const note = reader.getByLabel("Bilješka uz citat (nije obvezna)");
  await note.click();
  await note.pressSequentially("Ogledna zabilješka");
  expect(await page.evaluate(() => window.getSelection()?.toString() ?? "")).not.toContain("malom");
  await reader.getByRole("button", { name: "Spremi u bilježnicu" }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(JSON.stringify(sent[0])).toContain("U malom vrtu");
});
