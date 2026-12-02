// EDF-2 (P3): a first visit gets a short "Prvi koraci" notice by itself (no scrim); the guide opens on request. A spec
// that is not about the guide skips it as a student would, with the notice's "Preskoči vodič".
import type { Page } from "@playwright/test";

export async function skipGuide(page: Page): Promise<void> {
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  await page.getByRole("region", { name: "Prvi koraci" }).waitFor({ state: "detached", timeout: 2000 }).catch(() => undefined);
}
