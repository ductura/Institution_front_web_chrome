// ED-POB-118: paragraph layout on a numbered item. A border, a hanging and a first-line indent keep the number on one
// line and clear of the text. jsdom does not lay out, so this is measured in the browser. Synthetic text only.
import { createHash } from "node:crypto";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`;
const item = (n: number, text: string, layout: object) => ({ type: "orderedItem", id: id(n), children: [{ type: "text", text, marks: [] }], layout });

async function openWork(page: Page) {
  const jcs = canonicalizeJcs({ schemaVersion: 5, sources: [], nodes: [
    item(1, "Okvir oko stavke popisa.", { border: { sides: ["top", "right", "bottom", "left"], style: "single", width: 8 } }),
    item(2, "Viseća uvlaka stavke popisa.", { firstLineIndent: -567 }),
    item(3, "Uvlaka prvog retka stavke.", { firstLineIndent: 709 }),
  ] });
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
      ...result, workKind: "text", workSchemaVersion: 5, revisionZeroHash: REVISION_ZERO_V5_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"),
      document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

for (const width of [1440, 390]) {
  test(`layout keeps a list number clear of the text at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const editor = await openWork(page);
    const items = editor.locator("p.ordered-item");
    await expect(items).toHaveCount(3);
    const drawn = await items.evaluateAll((all) => all.map((node) => {
      const mark = getComputedStyle(node, "::before");
      const style = getComputedStyle(node);
      const range = document.createRange();
      range.selectNodeContents(node);
      // Screen pixels of one CSS pixel of the sheet, which may be zoomed.
      const zoom = node.getBoundingClientRect().width / (node as HTMLElement).offsetWidth;
      const textFrom = (range.getClientRects()[0]!.left - node.getBoundingClientRect().left) / zoom - parseFloat(style.borderLeftWidth);
      return { wrap: mark.whiteSpace, markIndent: parseFloat(mark.textIndent), textFrom, room: parseFloat(mark.width) };
    }));
    for (const { wrap, markIndent, textFrom, room } of drawn) {
      expect(wrap).toBe("nowrap");
      expect(markIndent).toBe(0);
      // The first letter starts after the room of the number.
      expect(textFrom).toBeGreaterThanOrEqual(room - 1);
    }
    // The first-line indent is still drawn.
    expect(drawn[2]!.textFrom).toBeGreaterThan(drawn[1]!.textFrom + 8);
    await items.last().evaluate((node) => node.scrollIntoView({ block: "center" }));
    if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/popis-oblikovanje-${width}.png` });
  });
}
