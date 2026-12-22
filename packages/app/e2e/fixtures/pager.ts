import { expect, type Page } from "@playwright/test";

/** A gap in px to a hundredth: the browser lays out in 1/64 px, so an 8 px gap can measure 7.99997. */
export const measuredGap = (gap: number) => Math.round(gap * 100) / 100;

/** "Stranica 1 od 3" stands apart from its two buttons, side by side or wrapped, on a wide and on a narrow screen. */
export async function expectSpacedPager(page: Page, name: string) {
  const wide = page.viewportSize()!;
  for (const width of [1440, 400]) {
    await page.setViewportSize({ width, height: wide.height });
    const apart = await page.getByRole("navigation", { name, exact: true }).evaluate((nav) => {
      const boxes = [...nav.children].map((el) => el.getBoundingClientRect());
      return boxes.slice(1).map((box, n) => Math.max(box.left - boxes[n]!.right, box.top - boxes[n]!.bottom));
    });
    expect(apart).toHaveLength(2);
    for (const gap of apart) expect(measuredGap(gap), `${width} px`).toBeGreaterThanOrEqual(8);
  }
  await page.setViewportSize(wide);
}
