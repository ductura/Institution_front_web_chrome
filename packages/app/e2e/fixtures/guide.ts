// ED-PROTO-JEDNAKO (P3): the "Prvi koraci" guide of a first visit is a dialog on a scrim (prototype #dlg), 700 ms after the
// editor opens. It lies over the bar and the panels, so a spec that is not about the guide skips it as a student would.
import type { Page } from "@playwright/test";

export async function skipGuide(page: Page): Promise<void> {
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  await page.getByRole("region", { name: "Prvi koraci" }).waitFor({ state: "detached", timeout: 2000 }).catch(() => undefined);
}
