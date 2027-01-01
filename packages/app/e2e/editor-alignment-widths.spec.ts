// E25: stored alignment and indent are drawn on the sheet at phone, tablet and desktop widths.
import { openClipboardWork } from "./fixtures/clipboard-work";
import { expect, test } from "./fixtures/test";

const LINE = "Knjižnica u malom mjestu čuva građu, posuđuje knjige i okuplja čitatelje svih uzrasta tijekom cijele godine.";
const paragraph = (n: number, extra: Record<string, unknown>) => ({
  type: "paragraph", id: `eeeeeeee-eeee-4eee-8eee-${String(n).padStart(12, "0")}`,
  children: [{ type: "text", text: `${n}. ${LINE}`, marks: [] }], ...extra,
});
const aligns = ["left", "center", "right", "justify"] as const;
const nodes = [
  ...aligns.map((align, i) => paragraph(i + 1, { align })),
  paragraph(5, { indent: 1 }), paragraph(6, { indent: 2 }), paragraph(7, { indent: 3, align: "right" }),
];

for (const width of [390, 768, 1440]) {
  test(`E25: alignment and indent stay on the sheet at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const { editor } = await openClipboardWork(page, page.context(), nodes);
    const line = (n: number) => editor.locator("p").filter({ hasText: `${n}. Knjižnica` });
    for (const [i, align] of aligns.entries()) await expect(line(i + 1)).toHaveCSS("text-align", align);
    await expect(line(7)).toHaveCSS("text-align", "right");

    const left = (n: number) => line(n).evaluate((el) => el.getBoundingClientRect().left);
    const [plain, one, two, three] = [await left(1), await left(5), await left(6), await left(7)];
    expect(one).toBeGreaterThan(plain);
    expect(two).toBeGreaterThan(one);
    expect(three).toBeGreaterThan(two);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await testInfo.attach(`sheet-${width}`, { body: await editor.screenshot(), contentType: "image/png" });
    await editor.screenshot({ path: `test-results/e25/sheet-${width}.png` });
  });
}
