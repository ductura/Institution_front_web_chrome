// The student's "Prilagodi desni panel" opens from the Mentor tab's "⋯" window, and "Sadržaj i komentari" from "Svi alati".
// These dialogs, "Proba predaje" and "Izjava o AI-ju" once stood inside a hidden part of a panel: they opened unseen and the page took no more clicks.
import { startWithEditorPanel } from "./open-editor-panel";
import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures/test";
import { pickAllTool } from "./fixtures/bar-tool";
import { openDraft } from "./fixtures/editor-draft";
import { skipGuide } from "./fixtures/guide";

const settings = (page: Page) => page.getByRole("dialog", { name: "Prilagodi desni panel" });
const more = (page: Page) => page.getByRole("button", { name: "Više o komentarima i mentoru" });

async function openFromMentor(page: Page) {
  await more(page).click();
  await page.getByRole("dialog").getByRole("button", { name: /Prilagodi desni panel/u }).click();
  await expect(settings(page)).toBeVisible();
  await expect(settings(page).getByRole("button", { name: "Zatvori", exact: true })).toBeInViewport({ ratio: 0.99 });
}

for (const width of [1440, 390]) {
  test(`the settings opened from the Mentor tab show, close by Escape and by the button, and give the page back at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await startWithEditorPanel(page);
    const { editor } = await openDraft(page);
    if (width === 390) await page.locator('[data-student-dock=""] [data-dock="mentor"]').click();
    for (const how of ["Escape", "Gotovo", "Zatvori"]) {
      await openFromMentor(page);
      if (how === "Escape") await page.keyboard.press("Escape");
      else await settings(page).getByRole("button", { name: how, exact: true }).click();
      await expect(settings(page)).toHaveCount(0);
      await expect(more(page)).toBeFocused();
    }
    if (width === 390) await page.keyboard.press("Escape");
    await editor.click();
    await expect(editor).toBeFocused();
    await page.keyboard.type("Pišem dalje. ");
    await expect(editor).toContainText("Pišem dalje.");
  });
}

test("the layouts Uz tekst and Ikone uz rub are chosen in the open dialog and stay after a reload", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 844 });
  await startWithEditorPanel(page);
  await openDraft(page);
  await openFromMentor(page);
  const layout = () => settings(page).getByLabel("Raspored", { exact: true });
  const shown = () => page.locator("[data-panel-scroll]").locator("xpath=..");
  for (const id of ["b", "c", "b"]) {
    // The panel is drawn anew under the dialog, which stays open for the next choice.
    await layout().selectOption(id);
    await expect(layout()).toHaveValue(id);
    await expect(shown()).toHaveAttribute("data-layout", id);
  }
  await page.keyboard.press("Escape");
  await expect(settings(page)).toHaveCount(0);
  const opener = page.locator("[data-right-settings] button:visible");
  await expect(opener).toBeFocused();
  await page.reload();
  await skipGuide(page);
  await expect(shown()).toHaveAttribute("data-layout", "b");
  await opener.click();
  await layout().selectOption("a");
  await settings(page).getByRole("button", { name: "Gotovo" }).click();
  await expect(shown()).toHaveAttribute("data-layout", "a");
  await expect(more(page)).toBeFocused();
});

test("Sadržaj i komentari from Svi alati shows the left settings with the Prikaz menu closed and with the panel hidden", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 844 });
  await openDraft(page);
  const left = page.getByRole("dialog", { name: "Prilagodi panel", exact: true });
  const toggle = page.locator('[data-side-toggle="left"]:visible');
  for (const hide of [false, true]) {
    if (hide) { await toggle.click(); await expect(toggle).toHaveAttribute("aria-expanded", "false"); }
    await pickAllTool(page, /^Sadržaj i komentari/u, "Sadržaj i komentari");
    await expect(left).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(left).toHaveCount(0);
    await toggle.click({ trial: true });
  }
});

for (const [name, title] of [["Proba predaje", "Proba predaje"], ["Izjava o AI-ju", "Izjava o korištenju generativne umjetne inteligencije"]] as const) {
  test(`${name} from Svi alati shows while the tab that holds it is hidden`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 844 });
    const { editor } = await openDraft(page);
    await expect(page.locator("#right-panel-work")).toBeHidden();
    await pickAllTool(page, new RegExp(`^${name}`, "u"), name);
    const window = page.getByRole("dialog", { name: title, exact: true });
    await expect(window).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(window).toHaveCount(0);
    await editor.click();
    await expect(editor).toBeFocused();
  });
}
