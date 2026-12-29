import { expect, test } from "./fixtures/test";
import { longWork, openInEditor } from "./fixtures/long-work";

for (const width of [390, 400, 640]) {
  test(`ED-STUD-MOBITEL-PRIJELOM: a readable sheet with a thin page break at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript(() => localStorage.setItem("ductura:editor:paged", "1"));
    const editor = await openInEditor(page, (await longWork()).document);
    const gap = editor.locator(".ductura-page-gap:not([data-end]) > .ductura-page-gap__g").first();
    await expect(gap).toBeVisible();
    const mark = await gap.evaluate((el) => {
      const rule = getComputedStyle(el, "::before");
      const style = getComputedStyle(el);
      return {
        paper: el.closest("article")?.getAttribute("data-pages"),
        height: parseFloat(style.height),
        band: parseFloat(style.getPropertyValue("--pg-gap")),
        line: [rule.position, rule.borderBlockStartStyle, rule.borderBlockStartWidth, rule.pointerEvents],
        color: rule.borderBlockStartColor,
      };
    });
    expect(mark.paper).toBe("paper");
    expect(mark.height).toBe(mark.band);
    expect(mark.line).toEqual(["absolute", "solid", "1px", "none"]);
    expect(mark.color).not.toBe("rgba(0, 0, 0, 0)");
    const first = editor.locator("p").filter({ hasText: "Odlomak 2 " }).first();
    expect(await first.evaluate((p) => parseFloat(getComputedStyle(p).fontSize))).toBeGreaterThanOrEqual(16);
    const last = editor.locator("p").filter({ hasText: "Završni ogledni odlomak." });
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    const stage = page.locator("[data-work-scroll]").filter({ has: editor });
    expect(await stage.evaluate((s) => s.scrollWidth <= s.clientWidth + 1)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
