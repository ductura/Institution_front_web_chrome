// ED-POB-46: break a long identifier visually, without inserting spaces into the code.
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { buildPrintHtml } from "../src/host/editor/export/local-print";
import { expect, test } from "./fixtures/test";

test("printed code wraps long tokens without changing whitespace or Croatian letters", async ({ page }) => {
  const block = FIXTURE_V4.nodes.find(node => node.type === "codeBlock")!;
  const source = "\t# Čćžđš <a> & b\n" + "naziv_".repeat(90) + " = 1";
  const doc = structuredClone(FIXTURE_V4);
  doc.nodes.splice(0, doc.nodes.length, { ...block, children: [{ type: "text", text: source, marks: [] }] });
  const output = await buildPrintHtml({
    doc, citations: { inText: () => "", entry: () => "", order: sources => sources },
  }, "Ispis koda");
  if (!output.ok) throw new Error(output.reason);
  await page.emulateMedia({ media: "print" });
  await page.setContent(output.html);
  const code = page.locator("pre");
  expect(await code.textContent()).toBe(source);
  await expect(code).toHaveCSS("color", "rgb(0, 0, 0)");
  await expect(code).toHaveCSS("background-color", "rgb(255, 255, 255)");
  for (const width of [400, 605]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await code.evaluate(el => ({
      extra: el.scrollWidth - el.clientWidth,
      lines: el.clientHeight / parseFloat(getComputedStyle(el).lineHeight),
    }));
    expect(dimensions.extra).toBeLessThanOrEqual(1);
    expect(dimensions.lines).toBeGreaterThan(2);
  }
});
