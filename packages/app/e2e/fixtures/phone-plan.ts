import { expect, type Locator, type Page } from "@playwright/test";

/** Check the expanded plan with a draft present, including the short landscape viewport. */
export async function checkPhonePlan(page: Page, plan: Locator, note: string) {
  const box = plan.getByRole("textbox").first();
  const portrait = page.viewportSize()!;
  await box.fill(note);
  for (const viewport of [portrait, { width: portrait.height, height: portrait.width }, portrait]) {
    await page.setViewportSize(viewport);
    await expect(box).toBeVisible();
    await expect(box).toHaveValue(note);
    await expect.poll(() => plan.evaluate(root => {
      const issues: string[] = [];
      if (root.scrollWidth > root.clientWidth + 1) issues.push("horizontal overflow");
      for (const control of root.querySelectorAll<HTMLElement>("button, summary, select, textarea")) {
        const { width, height } = control.getBoundingClientRect();
        if (!width && !height) continue;
        if (height < 44 || width < 44) issues.push(control.tagName + " too small");
        if (control.matches("select, textarea") && parseFloat(getComputedStyle(control).fontSize) < 16) {
          issues.push(control.tagName + " below 16px");
        }
      }
      return issues;
    })).toEqual([]);
  }
}
