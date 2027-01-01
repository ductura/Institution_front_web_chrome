// ED-NOV-11. A real, local two-page PDF, an invented work and the student proof upload.
import { startWithEditorPanel } from "./open-editor-panel";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { openInEditor } from "./fixtures/long-work";
import { id } from "./fixtures/teacher-submitted";
import { expect, test } from "./fixtures/test";

const SOURCE = { id: id(600), type: "book", authors: [{ kind: "person", family: "Oglednić", given: "Ivo" }], year: 2019, title: "Ogledna knjiga o vrtovima", place: "Zagreb", publisher: "Ogledna naklada" };
const OTHER = { ...SOURCE, id: id(602), year: 2018, title: "Ogledni atlas rijeka" };
const DOCUMENT = Buffer.from(canonicalizeJcs({ schemaVersion: 4, sources: [SOURCE, OTHER], nodes: [
  { type: "paragraph", id: id(1), children: [{ type: "text", text: "Vrt okuplja susjede.", marks: [] }] },
] }));

// All objects are ASCII so string offsets are byte offsets in the cross-reference table.
function localPdf() {
  const page = (stream: number) => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 450 250] /Resources << /Font << /F1 5 0 R >> >> /Contents ${stream} 0 R >>`;
  const content = (line: string) => {
    const data = `BT /F1 12 Tf 20 180 Td (${line}) Tj ET\n`;
    return `<< /Length ${data.length} >>\nstream\n${data}endstream`;
  };
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
    page(6), page(7),
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    content("U malom vrtu uz rijeku raste mnogo divljih biljaka."),
    content("Zimi se stanovnici sela okupljaju u velikoj dvorani."),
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

test("the student compares wording on demand, privately and only on the current PDF page", async ({ page }) => {
  await startWithEditorPanel(page);
  const sheet = await openInEditor(page, DOCUMENT);
  await expect(sheet).toContainText("Vrt okuplja susjede.");
  const proofs = `**/sources/${SOURCE.id}/proofs`;
  const uploads: string[] = [];
  await page.route(proofs, (route) => {
    const request = route.request();
    if (request.method() === "GET") return route.fulfill({ json: { proofs: [] } });
    if (request.method() !== "POST") return route.fulfill({ status: 405 });
    uploads.push(request.postDataBuffer()?.toString("utf8") ?? "");
    const proofId = id(601);
    const imagePath = new URL(request.url()).pathname + "/" + proofId + "/image";
    return route.fulfill({ status: 201, json: { id: proofId, page: "2", note: "Javna biljeska", imagePath } });
  });

  await page.getByRole("tab", { name: /^Izvori/u }).click();
  const dialog = page.getByRole("dialog", { name: "Potvrda iz izvora" });
  const toggle = dialog.getByText("Provjera parafraze", { exact: true });
  const edit = page.locator("dialog").and(page.getByRole("dialog", { name: "Uredi izvor", exact: true }));
  const openPdf = async (source: typeof SOURCE) => {
    await page.locator("[data-literature-entry]").filter({ hasText: source.title }).getByRole("button", { name: "Detalji" }).click();
    await expect(edit).toBeVisible();
    const chooser = page.waitForEvent("filechooser");
    await page.locator(`[data-source-proofs="${source.id}"]`).getByRole("button", { name: "PDF", exact: true }).click();
    await (await chooser).setFiles({ name: "vrt.pdf", mimeType: "application/pdf", buffer: localPdf() });
    await expect(toggle).toBeVisible({ timeout: 20_000 });
    await toggle.click();
  };

  const marker = "PrivatnoEDNOV11";
  const sentence = marker + " U malom vrtu uz rijeku raste nekoliko divljih biljaka.";
  let leaked = false;
  page.on("request", (request) => {
    if (request.url().includes(marker) || request.postDataBuffer()?.includes(marker)) leaked = true;
  });
  const field = dialog.getByLabel("Vaša rečenica");
  const check = dialog.getByRole("button", { name: "Usporedi sa stranicom" });
  const close = dialog.getByText(/Dio rečenice vrlo je blizak/u);
  // Open the same PDF at the same page for another source. No private draft follows it.
  await openPdf(OTHER);
  await field.fill(sentence);
  await check.click();
  await expect(close).toBeVisible();
  await dialog.getByRole("button", { name: "Odustani" }).click();
  await expect(dialog).toHaveCount(0);
  // The source form may already have closed when the proof dialog took focus.
  if (await edit.isVisible()) await page.keyboard.press("Escape");
  await expect(edit).toHaveCount(0);
  await openPdf(SOURCE);
  await expect(field).toHaveValue("");
  await expect(close).toHaveCount(0);
  await field.fill(sentence);
  await expect(close).toHaveCount(0);
  // The open page is compared on the device: the answer comes with the network gone, as advice without a measure.
  await page.context().setOffline(true);
  await check.click();
  await expect(close).toBeVisible();
  await expect(dialog).not.toContainText(/%|posto|kopiran/iu);
  await page.context().setOffline(false);
  // The printed page label is metadata, independent of the loaded PDF page.
  await dialog.getByLabel("Stranica u izvoru").fill("14");
  await expect(field).toBeVisible();
  await expect(field).toHaveValue(sentence);
  await expect(close).toBeVisible();
  await field.fill(sentence + " Još.");
  await expect(close).toHaveCount(0);
  await check.click();
  await expect(close).toBeVisible();

  await dialog.getByRole("button", { name: "Sljedeća stranica" }).click();
  await expect(dialog.getByText("Stranica PDF-a 2 od 2")).toBeVisible();
  await expect(close).toHaveCount(0);
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(field).toHaveValue("");
  await expect(close).toHaveCount(0);
  await dialog.getByLabel("Stranica u izvoru").fill("2");
  await dialog.getByLabel("Bilješka (nije obvezno)", { exact: true }).fill("Javna biljeska");
  await field.fill(sentence);
  await check.click();
  await expect(dialog.getByText(/To ne potvrđuje ispravnost parafraze/u)).toBeVisible();
  await expect(dialog).not.toContainText(/%|posto|kopiran/iu);
  expect(uploads).toHaveLength(0);

  await dialog.getByRole("button", { name: "Spremi isječak" }).click();
  await expect(dialog).toHaveCount(0);
  expect(uploads).toHaveLength(1);
  const body = uploads[0]!;
  expect(body.includes("Javna biljeska")).toBe(true);
  expect(Array.from(body.matchAll(/; name="([^"]+)"/g), (match) => match[1]).sort()).toEqual(["image", "note", "page", "requestKey"]);
  expect(body.includes(marker)).toBe(false);
  expect(leaked).toBe(false);
  await expect(sheet).not.toContainText(marker);
});
