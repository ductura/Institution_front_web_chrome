// A first visit opens the "Prvi koraci" guide by itself (prototype, Daniel 3. 12.; a student already writing only gets the short notice). A spec
// that is not about the guide skips it as a student would, with "Preskoči vodič" (present in the notice and in the guide).
import type { Page } from "@playwright/test";

export async function skipGuide(page: Page): Promise<void> {
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  await page.getByRole("dialog", { name: "Prvi koraci" }).or(page.getByRole("region", { name: "Prvi koraci" })).waitFor({ state: "detached", timeout: 2000 }).catch(() => undefined);
}
