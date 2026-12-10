// The live work page keeps the review tools closed (WorkFold); the process summary and the origin map are on "Sažetak procesa".
// A spec that checks a card inside opens the group as a teacher does, by its summary; the card is then checked unchanged.
import type { Page } from "@playwright/test";

import { workFrameMessages as text } from "../../src/host/teacher/n06/messages.hr";

export async function openWorkFolds(page: Page, groups: readonly string[] = [text.foldTools]): Promise<void> {
  for (const name of groups) {
    const summary = page.locator("details > summary").filter({ hasText: name });
    await summary.waitFor({ state: "visible" });
    const open = await summary.evaluate((node) => (node.parentElement as HTMLDetailsElement).open);
    if (!open) await summary.click();
  }
}
