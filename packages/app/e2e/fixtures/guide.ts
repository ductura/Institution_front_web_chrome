// A first visit opens the "Vodič" spotlight tour by itself. A spec
// that is not about the guide skips it as a student would, with "Preskoči vodič" (present on the tour card).
import type { Page } from "@playwright/test";

export async function skipGuide(page: Page): Promise<void> {
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  // Either the card opens, or the editor says it was already seen by this person and never will (useEditorTour).
  const seen = page.locator('html[data-editor-tour="seen"]');
  await skip.or(seen).first().waitFor({ state: "attached", timeout: 5000 }).catch(() => undefined);
  if (await seen.count()) await settled(page);
  else await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  await page.locator('[role="dialog"][aria-labelledby="tour-title"]').waitFor({ state: "detached", timeout: 2000 }).catch(() => undefined);
}

/** Ready to be used: the tools of a writable sheet are enabled and nothing is still fading in. */
async function settled(page: Page) {
  await page.waitForFunction(() => {
    const writable = document.querySelector('.ProseMirror[contenteditable="true"]');
    if (writable && document.querySelector<HTMLButtonElement>('button[data-toolbar-action="block"]')?.disabled) return false;
    return document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getComputedTiming().iterations === Infinity);
  }, undefined, { timeout: 5000 }).catch(() => undefined);
}

/** Ctrl+K can open a native modal just as the first-visit tour appears.
 * A button behind that modal is inert. Leave the handler armed for when
 * the modal closes, without intercepting actions inside the command box. */
export async function skipLateGuide(page: Page) {
  const available = page.locator("body:not(:has(dialog:modal))");
  await page.addLocatorHandler(available.getByRole("button", { name: "Preskoči vodič" }), button => button.click());
}
