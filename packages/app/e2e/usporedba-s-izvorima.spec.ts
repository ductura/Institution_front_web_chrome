// ED-POB-168: Pregled, Provjere: the student adds a PDF of their own and sees where the work has its text without
// quotation marks, in the work and in the source, and the number the source does not have. Nothing is sent. Every value is invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { axe, settle } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const SHARED = "mjerenje protoka vode u gradskom vodovodu tijekom ljetnih mjeseci pokazuje stabilan rast potrosnje";
const TEXT = `Autori navode da ${SHARED} u svim naseljima. Najveći izmjereni protok bio je 310 mm, a snaga crpke 42 kW.`;

/** A plain PDF of one text line a page. */
function pdfOf(pages: string[]): Buffer {
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...pages.flatMap((text, i) => {
      const content = `BT /F1 8 Tf 40 740 Td (${text}) Tj ET`;
      return [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
        `<< /Length ${content.length} >>\nstream\n${content}\nendstream`];
    })];
  let pdf = "%PDF-1.4\n";
  const at = objects.map((object, i) => { const start = pdf.length; pdf += `${i + 1} 0 obj\n${object}\nendobj\n`; return start; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}`;
  return Buffer.from(`${pdf}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
}

async function openWork(page: Page) {
  const manuscript = structuredClone(FIXTURE_V4);
  manuscript.nodes = manuscript.nodes.filter((node) => node.type === "heading" || node.type === "paragraph").slice(0, 2);
  for (const node of manuscript.nodes) if (node.type === "paragraph") node.children = [{ type: "text", text: TEXT, marks: [] }];
  const jcs = canonicalizeJcs({ ...manuscript, schemaVersion: 4 });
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

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`ED-POB-168: the same text and a missing number lead to their place at ${width}px`, async ({ page }, info) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    await openWork(page);
    const tab = page.getByRole("tab", { name: /Pregled/ });
    const openChecks = async () => {
      if (!(await tab.isVisible())) await page.getByRole("button", { name: "Mentor", exact: true }).first().click();
      await tab.click();
      await page.getByRole("button", { name: /^Svi alati pregleda/u }).click();
      await page.getByRole("button", { name: "Provjere", exact: true }).click();
    };
    await openChecks();
    const card = page.getByRole("region", { name: "Usporedba s Vašim izvorima" });
    await expect(card.getByRole("button", { name: "Dodaj izvore" })).toBeVisible();

    // Only files of the application itself (pdf.js, its worker) may load; no request may carry anything.
    const sent: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      const own = url.protocol === "blob:" || url.protocol === "data:" || (url.origin === new URL(page.url()).origin && !url.pathname.startsWith("/api/"));
      if (request.method() !== "GET" || !own) sent.push(`${request.method()} ${request.url()}`);
    });
    const chooser = page.waitForEvent("filechooser");
    await card.getByRole("button", { name: "Dodaj izvore" }).click();
    await (await chooser).setFiles({ name: "vodovod.pdf", mimeType: "application/pdf", buffer: pdfOf(["Ogledni uvod.", `Zakljucno, ${SHARED}. Snaga je 42 kW.`]) });
    await expect(card.getByText("2 stranice")).toBeVisible();
    await card.getByRole("button", { name: "Usporedi rad s izvorima" }).click();
    await expect(card.getByRole("heading", { name: "Isti tekst bez navodnika (1)" })).toBeVisible();
    await expect(card.getByText("vodovod.pdf, 2. stranica datoteke")).toBeVisible();
    await expect(card.locator("mark")).toHaveText(SHARED);
    await expect(card.getByRole("heading", { name: "Brojke kojih nema u dodanim izvorima (1)" })).toBeVisible();
    await expect(card).not.toContainText(/prepisan|kopiran|%/i);
    expect(sent.filter((line) => !line.includes("/api/v1/evidence/"))).toEqual([]);
    await card.getByRole("heading", { name: "Isti tekst bez navodnika (1)" }).scrollIntoViewIfNeeded();
    await settle(page);
    await axe(page, info, `usporedba-s-izvorima-${width}`);

    const selected = () => page.evaluate(() => getSelection()?.toString());
    await card.getByRole("button", { name: `Pokaži u radu: ${SHARED.slice(0, 20)}` }).click();
    await expect(page.getByRole("dialog", { name: "Svi alati pregleda" })).toHaveCount(0);
    await expect.poll(selected).toBe(SHARED);
    // The list is still there when the student comes back for the next place.
    await openChecks();
    await card.getByRole("button", { name: "Pokaži u radu: 310 mm" }).click();
    await expect.poll(selected).toBe("310 mm");
  });
}
