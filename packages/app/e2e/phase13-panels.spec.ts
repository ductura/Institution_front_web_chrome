// One existing draft throughout. Switching panels or cancelling a dialog must not
// submit the work, start a conversation or change the manuscript.
import { startWithEditorPanel } from "./open-editor-panel";
import { expect, test, type Page } from "./fixtures/test";
import { openDraft, studentPath as path } from "./fixtures/editor-draft";
import { DOKUMENT_T1 } from "../test-fakes/viz-predaja";

async function dismiss(page: Page, name: string) {
  const dialog = page.getByRole("dialog", { name, exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
}

test("a student uses both desktop sidebars and returns to the same draft without sending anything", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await startWithEditorPanel(page);
  const { editor, writes: mutations } = await openDraft(page, "student", "prototip");
  await expect(editor).toContainText("Teorijski okvir");
  const before = await editor.textContent();
  const rail = page.locator('aside[aria-label="Struktura rada"]');
  const panel = page.locator("[data-panel-scroll]");
  const tab = (name: RegExp) => panel.getByRole("tab", { name });
  const current = async (name: RegExp) => {
    const selected = tab(name);
    await expect(selected).toHaveAttribute("aria-selected", "true");
    await expect(panel.getByRole("tabpanel")).toHaveCount(1);
    await expect(panel.getByRole("tabpanel")).toHaveAttribute("id", (await selected.getAttribute("aria-controls"))!);
  };

  await test.step("Find a chapter, inspect its actions and return keyboard focus to the outline", async () => {
    const name = "Traži naslov u strukturi";
    await rail.locator(".outline__head").getByRole("button", { name }).click();
    const search = rail.getByRole("searchbox", { name });
    await search.fill("Teorijski okvir");
    const more = rail.getByRole("button", { name: /^Radnje za poglavlje: .*Teorijski okvir/u });
    await more.click();
    await expect(page.getByRole("menuitem", { name: "Preimenuj" })).toBeVisible();
    await dismiss(page, "Više radnji nad poglavljem");
    await expect(more).toBeFocused();
    await search.fill("");
    await expect(rail.locator(".outline__link").filter({ hasText: "Zaključak" })).toBeVisible();
  });

  await test.step("Filter mentor comments and close the revision plan", async () => {
    await tab(/^Mentor/u).click();
    await current(/^Mentor/u);
    const mentor = panel.locator("[data-mentor-tab]");
    const filters = mentor.locator(".mentor-tab__filter");
    await filters.nth(1).click();
    await expect(mentor).toHaveAttribute("data-show", "solved");
    await filters.first().click();
    await expect(mentor).toHaveAttribute("data-show", "open");
    await mentor.locator("[data-row=plan]").click();
    await dismiss(page, "Plan dorade");
    await expect(mentor.locator(".mentor-tab__ask")).toBeEnabled();
  });

  await test.step("Move by keyboard to Sources and cancel both source operations", async () => {
    await tab(/^Mentor/u).press("ArrowRight");
    await current(/^Izvori/u);
    await expect(tab(/^Izvori/u)).toBeFocused();
    await panel.getByRole("button", { name: "Novi izvor", exact: true }).click();
    await dismiss(page, "Novi izvor");
    await panel.getByRole("button", { name: "Uvezi izvore", exact: true }).click();
    await dismiss(page, "Uvezi izvore");
  });

  await test.step("Inspect the review tools for the whole manuscript", async () => {
    await tab(/^Pregled/u).click();
    await current(/^Pregled/u);
    await panel.getByRole("button", { name: /^Svi alati pregleda/u }).click();
    const tools = page.locator("[data-pregled]");
    await tools.getByRole("button", { name: "Cijeli rad", exact: true }).click();
    const numbers = tools.getByRole("group", { name: "Podprikazi Pregleda" })
      .getByRole("button", { name: "Brojke bez izvora", exact: true });
    await numbers.click();
    await expect(numbers).toHaveAttribute("aria-pressed", "true");
    await dismiss(page, "Svi alati pregleda");
  });

  await test.step("Open the declaration without confirming or submitting", async () => {
    await tab(/^Rad\b/u).click();
    await current(/^Rad\b/u);
    await panel.locator("[data-declaration-entry] button").click();
    await dismiss(page, "Izjava o korištenju generativne umjetne inteligencije");
    const submit = panel.getByRole("region", { name: "Predaja rada" }).getByRole("link", { name: /^Predaja rada/u });
    await expect(submit).toHaveAttribute("href", `${path}/predaja`);
  });

  await test.step("Cancel the assistant dialog and return to Mentor with Home", async () => {
    await tab(/^Pomoćnik/u).click();
    await current(/^Pomoćnik/u);
    await panel.locator('[data-entry="assistant-chat"]').click();
    await dismiss(page, "Pitaj asistenta");
    await tab(/^Pomoćnik/u).press("Home");
    await current(/^Mentor/u);
    await expect(tab(/^Mentor/u)).toBeFocused();
  });

  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(page.locator("button[data-mentor-switch]")).not.toHaveAttribute("aria-pressed");
  await expect(editor).toBeVisible();
  expect(await editor.textContent()).toBe(before);
  // Opening the draft can refresh its live copy for the mentor. No other write is expected.
  expect(mutations.filter(url => url !== `/api/v1/live/${DOKUMENT_T1}`)).toEqual([]);
  await editor.focus();
  await page.keyboard.insertText("Dopuna nakon pregleda.");
  await expect(editor).toContainText("Dopuna nakon pregleda.");
});
