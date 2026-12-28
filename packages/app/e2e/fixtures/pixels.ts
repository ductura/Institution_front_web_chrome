import type { Locator, Page } from "@playwright/test";

/**
 * UREDIVAC-CRNO: the colours that are really on the screen in a part, not the ones in its style (a blur, a veil or a shadow
 * changes only these). `main` is the most common colour; `tints` is the share of pixels that are almost, but not quite, it.
 */
export async function pixels(page: Page, part: Locator) {
  let box = (await part.boundingBox())!;
  // A work may open at a later chapter. Bring only offscreen paper text into
  // the screenshot, never a control or panel whose placement is under test.
  const viewport = page.viewportSize();
  if (viewport && (box.y + box.height <= 0 || box.y >= viewport.height) &&
      await part.evaluate(el => el.matches("article.sheet h1, article.sheet .ProseMirror p"))) {
    await part.scrollIntoViewIfNeeded();
    box = (await part.boundingBox())!;
  }
  const png = (await page.screenshot({ clip: box, animations: "disabled", scale: "css" })).toString("base64");
  return page.evaluate(async (data) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: "image/png" }));
    const paint = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
    paint.drawImage(image, 0, 0);
    const { data: rgba } = paint.getImageData(0, 0, image.width, image.height);
    const seen = new Map<string, number>();
    for (let at = 0; at < rgba.length; at += 4) {
      const colour = `rgb(${rgba[at]}, ${rgba[at + 1]}, ${rgba[at + 2]})`;
      seen.set(colour, (seen.get(colour) ?? 0) + 1);
    }
    const main = [...seen].sort((a, b) => b[1] - a[1])[0]![0];
    const read = (colour: string) => colour.match(/\d+/gu)!.map(Number);
    const near = [...seen].filter(([colour]) => colour !== main && read(colour).every((value, i) => Math.abs(value - read(main)[i]!) <= 4));
    return { main, tints: near.reduce((sum, [, count]) => sum + count, 0) / (rgba.length / 4) };
  }, png);
}
