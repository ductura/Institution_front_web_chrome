// ED-POB-89: the first row of the new table is the row selected in the editor.
import { createHash } from "node:crypto";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import type { DocxInput } from "../src/host/editor/export/local-docx";
import { buildPrintHtml } from "../src/host/editor/export/local-print";
import { SCREENS } from "./a11y/screens";
import { localCopies } from "./fixtures/local-copies";
import { skipGuide } from "./fixtures/guide";
import { barItem, pressBarItem } from "./fixtures/table-bar";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

test.use({ viewport: { width: 1440, height: 900 } });

test("Više za tablicu splits from the chosen row, rejoins the neighbour and undoes each change", async ({ page }) => {
  test.slow();
  const jcs = canonicalizeJcs({ schemaVersion: 4, sources: [], nodes: [
    { type: "paragraph", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1", children: [] },
    { type: "table", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2", header: true, stripes: false, landscape: false,
      rows: [["Grad", "Broj"], ["Osijek", "15"], ["Rijeka", "24"]] },
  ] });
  const fake = generatedServer("puno");
  let sent = "";
  let comments: "empty" | "blocked" | "unavailable" = "empty";
  let nodeId = "", reads = 0;
  await page.route("**/api/v1/**", (route) => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (path === "/api/v1/comments/list") {
      reads++;
      if (comments === "unavailable") return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: { comments: comments === "empty" ? [] : [{
        threadId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3", commentId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4",
        position: 1, authorRole: "teacher", isOwn: false, body: "Objasnite ove brojke.",
        anchor: null, place: { type: "node", nodeId, quote: "" }, state: "open",
        createdWindow: "2026-11-04T09:00:00.000Z", deletedWindow: null, revision: 1,
      }] } });
    }
    if (path === "/api/v1/evidence/commit") {
      const { document } = req.postDataJSON() as { document?: string };
      if (document) sent = Buffer.from(document, "base64").toString("utf8");
      // No server acknowledgement. Reload must use the pending local snapshot.
      return;
    }
    const response = fake.answer("student", req.method(), path, req.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const opened = JSON.parse(response.body ?? "{}");
    delete opened.schemaVersion;
    return route.fulfill({ json: { ...opened, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64") } });
  });
  await page.goto(`/aplikacija${SCREENS.find(({ name }) => name === "student: rad")!.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  const tables = editor.locator('[data-atom="table"]');
  const first = tables.first();
  const cells = tables.locator("[data-row][data-col]");
  const original = ["Grad", "Broj", "Osijek", "15", "Rijeka", "24"];
  await expect(cells).toHaveText(original);
  await skipGuide(page);
  await first.locator('[data-row="1"][data-col="0"]').click();
  const more = "Više za tablicu", join = "Spoji sa sljedećom tablicom";
  const split = await barItem(page, more, "Podijeli tablicu od 2. retka");
  await split.focus();
  await page.keyboard.press("Enter");
  await expect(tables).toHaveCount(2);
  await expect(first.locator("tr")).toHaveCount(1);
  await expect(tables.last().locator("tr")).toHaveCount(2);
  await expect(cells).toHaveText(original);
  const savedTables = () => page.evaluate(localCopies, '"type":"table"');
  await expect.poll(savedTables).toBe(2);
  await expect.poll(() => sent).toContain("Osijek");
  const input: DocxInput = { doc: JSON.parse(sent), citations: { inText: () => "", entry: () => "", order: sources => sources } };
  const saved = input.doc.nodes.filter(node => node.type === "table");
  expect(saved).toMatchObject([
    { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2", header: true, rows: [["Grad", "Broj"]] },
    { header: false, rows: [["Osijek", "15"], ["Rijeka", "24"]] },
  ]);
  expect(saved[1]!.id).not.toBe(saved[0]!.id);
  const print = await buildPrintHtml(input, "Pokus");
  if (!print.ok) throw new Error(print.reason);
  const printed = await page.evaluate(html => {
    const doc = new DOMParser().parseFromString(html, "text/html");
    return Array.from(doc.querySelectorAll("table"), grid => Array.from(grid.rows, row => row.textContent));
  }, print.html);
  expect(printed).toEqual([["GradBroj"], ["Osijek15", "Rijeka24"]]);
  await test.info().attach("split-table", { body: sent, contentType: "application/json" });
  nodeId = saved[1]!.id;
  // A thread on a whole table leaves no highlight. In both refusal cases the first table must stay intact.
  for (const outcome of ["blocked", "unavailable"] as const) {
    comments = outcome;
    await first.locator('[data-row="0"][data-col="0"]').click();
    const previous = reads;
    await pressBarItem(page, more, join);
    await expect.poll(() => reads).toBeGreaterThan(previous);
    await expect(page.locator('[data-table-bar] [role="alert"]')).toContainText('Tablice nisu spojene.');
    await expect(tables).toHaveCount(2);
    await expect(cells).toHaveText(original);
    await expect.poll(savedTables).toBe(2);
  }
  comments = "empty";
  await first.locator('[data-row="0"][data-col="0"]').click();
  await pressBarItem(page, more, join);
  await expect(tables).toHaveCount(1);
  await expect(cells).toHaveText(original);
  await expect.poll(savedTables).toBe(1);
  await editor.locator("p").first().click();
  await page.keyboard.press("Control+z");
  await expect(tables).toHaveCount(2);
  await expect(cells).toHaveText(original);
  await expect.poll(savedTables).toBe(2);
  await page.keyboard.press("Control+z");
  await expect(tables).toHaveCount(1);
  await expect.poll(savedTables).toBe(1);
  await expect(cells).toHaveText(original);

  await page.keyboard.press("Control+Shift+z");
  await expect(tables).toHaveCount(2);
  await expect.poll(savedTables).toBe(2);
  await page.reload();
  await expect(tables).toHaveCount(2);
  await expect(first.locator("tr")).toHaveCount(1);
  await expect(cells).toHaveText(original);
  await first.locator('[data-row="0"][data-col="0"]').click();
  await pressBarItem(page, more, join);
  await expect.poll(savedTables).toBe(1);
  await page.reload();
  await expect(tables).toHaveCount(1);
  await expect(cells).toHaveText(original);
});
