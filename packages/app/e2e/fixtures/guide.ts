// A first visit opens the "Vodič" spotlight tour by itself. A spec
// that is not about the guide skips it as a student would, with "Preskoči vodič" (present on the tour card).
import type { Page } from "@playwright/test";

export async function skipGuide(page: Page): Promise<void> {
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  await page.locator('[role="dialog"][aria-labelledby="tour-title"]').waitFor({ state: "detached", timeout: 2000 }).catch(() => undefined);
}
