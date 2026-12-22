// The live work page keeps the review tools closed (WorkFold); the process summary and the origin map are on "Sažetak procesa".
// A spec that checks a card inside opens the group as a teacher does, by its summary; the card is then checked unchanged.
import type { Page } from "@playwright/test";

import { workFrameMessages as text } from "../../src/host/teacher/n06/messages.hr";

export async function openWorkFolds(page: Page, groups: readonly string[] = [text.foldTools]): Promise<void> {
  for (const name of groups) {
    const summary = page.locator("details > summary").filter({ hasText: name });
    await summary.waitFor({ state: "attached" });
    // On a submitted work the review tools sit in a tab of the rail; the teacher first picks that tab.
    const panel = page.locator("[role=tabpanel]").filter({ has: summary });
    if (await panel.count() && await panel.first().isHidden()) {
      const tab = await panel.first().getAttribute("aria-labelledby");
      if (tab) await page.locator(`[id="${tab}"]`).click();
    }
    await summary.waitFor({ state: "visible" });
    const open = await summary.evaluate((node) => (node.parentElement as HTMLDetailsElement).open);
    if (!open) await summary.click();
  }
}

/**
 * WEB-PREDAJA-SAZETO: the steps of the submission fold each check and each part of the summary into one line.
 * Before an axe scan every fold is opened, so the scan sees the whole page and not only its closed lines.
 */
export async function openAllFolds(page: Page): Promise<void> {
  const closed = page.locator("main details:not([open]) > summary");
  for (let n = await closed.count(); n > 0; n = await closed.count()) await closed.first().click();
}
