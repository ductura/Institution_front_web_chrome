import { test, expect } from "./fixtures/test";
import { annotatedReplay, serveReplay } from "./fixtures/replay-annotations";

test.use({ hasTouch: true });
for (const role of ["student", "teacher"] as const) {
  test(role + ": follow a change into the shared player and return to the last session", async ({page}) => {
    const {path} = await serveReplay(page, role, await annotatedReplay());
    await page.setViewportSize(role === "student" ? {width:360, height:844} : {width:1440, height:900});
    await page.goto(path);
    const panel = page.locator("[data-session-panel]");
    const columns = page.locator("[data-made] button[aria-pressed]");
    // A phone opens the chart by weeks; this walk is about sessions.
    await page.locator("[data-made]").getByText("Sesije", { exact: true }).click();
    await expect(columns).toHaveCount(3);
    await panel.getByLabel("Brzina puštanja").selectOption("0.5");
    await panel.getByRole("button", {name:"Pusti sesiju ovdje"}).tap();
    await expect(panel.getByLabel("Mjesto u sesiji")).toHaveValue("0");
    await columns.nth(1).tap();
    await expect(panel.getByRole("button", {name:"Pusti sesiju ovdje"})).toHaveAttribute("aria-pressed", "false");
    await panel.getByRole("tab", {name:/Promjene/}).tap();
    const jump = panel.getByRole("button", {name:/Otvori u reprodukciji: .*promjena 2$/});
    await jump.tap();
    const player = page.locator("[data-rp-window]");
    await expect(player).toBeVisible();
    await expect(player.getByLabel("Položaj u zapisu")).toHaveValue("2");
    // The rows of the sessions: from the settings on a phone, from the bar's own button on a desktop.
    if (role === "student") await player.getByRole("button", {name:"Postavke", exact:true}).tap();
    await player.getByRole("button", {name:role === "student" ? "Prikaži trake sesija" : "Sesije", exact:true}).tap();
    await player.locator("#rp-lanes button").nth(2).tap();
    await player.getByRole("button", {name:"Natrag na reprodukciju rada", exact:true}).tap();
    await expect(player).toBeHidden();
    await expect(columns.last()).toHaveAttribute("aria-pressed", "true");
    await expect(panel.getByRole("heading", {name:"Sesija 3"})).toBeVisible();
    await expect(page.getByRole("button", {name:"Reproduciraj cijeli rad", exact:true})).toBeFocused();
  });

  test(role + ": use the keyboard to follow a sentence on the sheet to its recorded change", async ({ page }) => {
    const { path } = await serveReplay(page, role, await annotatedReplay());
    await page.setViewportSize(role === "student" ? { width: 360, height: 800 } : { width: 1440, height: 900 });
    await page.goto(path);
    const panel = page.locator("[data-session-panel]");
    await panel.getByRole("button", { name: "Sljedeća sesija" }).press("Enter");
    await panel.locator("[data-open-paragraph]").first().press("Enter");
    const player = page.locator("[data-rp-window]");
    const dialog = player.locator("#rp-paragraph");
    await dialog.getByRole("button", { name: "Nastanak rečenice" }).press("Enter");
    const sentence = dialog.getByLabel("Odaberite rečenicu iz prikazanog odlomka");
    const option = sentence.locator("option").filter({ hasText: "Prvi dio prijedloga." });
    await sentence.selectOption((await option.getAttribute("value"))!);
    await dialog.getByRole("button", { name: "Prikaži promjenu 2 u radu" }).press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(player.getByLabel("Položaj u zapisu")).toHaveValue("2");
  });
}

test("the overview compares adjacent sessions and opens an exact search result", async ({ page }) => {
  const { path } = await serveReplay(page, "teacher", await annotatedReplay());
  await page.goto(path);
  const overview = page.locator("[data-made]");
  const compare = overview.getByRole("button", { name: "Usporedi dvije" });
  await compare.click();
  const player = page.locator("[data-rp-window]");
  const controls = player.getByRole("group", { name: "Izbor usporedbe" });
  await expect(controls.getByLabel("Prva verzija")).toHaveValue("1");
  await expect(controls.getByLabel("Druga verzija")).toHaveValue("2");
  await page.keyboard.press("Escape");
  await expect(compare).toBeFocused();
  await overview.getByRole("button", { name: "Nađi riječ", exact: true }).click();
  const field = overview.getByRole("searchbox", { name: "Nađi riječ u zapisu" });
  await field.fill("zavrsni");
  await field.press("Enter");
  await expect(page.getByRole("combobox", { name: "Traži riječi u zapisu" })).toHaveValue("zavrsni");
  await page.getByRole("option", { name: /Završni/ }).click();
  await expect(player.getByLabel("Položaj u zapisu")).toHaveValue("4");
  await page.keyboard.press("Escape");
  await expect(field).toBeFocused();
  await page.locator('[data-moment="text"]').click();
  await expect(player.getByLabel("Položaj u zapisu")).toHaveValue("1");
});

test("the open timeline lets the pointer reach the legend picker above its edge", async ({ page }) => {
  const { path } = await serveReplay(page, "teacher", await annotatedReplay());
  await page.goto(path);
  await page.locator("details[data-replay-story] > summary").click();
  const timeline = page.getByRole("heading", { name: "Crta promjena s oznakama" });
  await timeline.click();
  await page.getByRole("group", { name: "Vrste oznaka" }).getByRole("button", { name: "Lijepljenje" }).click();
  await page.locator('[data-picker="legend"]').getByRole("button").click({ timeout: 5000 });
  await expect(page.getByRole("button", { name: "Otvori promjenu 5 u reprodukciji" })).toBeVisible();
});

for (const role of ["student", "teacher"] as const) {
  test(role + ": go back to the previously viewed change", async ({ page }) => {
    const { path } = await serveReplay(page, role, await annotatedReplay());
    const phone = role === "student";
    await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.goto(path);
    await page.locator("[data-session-panel] [data-open-paragraph]").first().press("Enter");
    const player = page.locator("[data-rp-window]");
    await player.locator("#rp-paragraph").getByRole("button", { name: "Zatvori" }).first().press("Enter");
    const position = player.getByLabel("Položaj u zapisu");
    const back = player.getByRole("button", { name: "Natrag na prethodni pogled" });
    await position.focus();
    const before = await position.inputValue();
    await position.press(before === "1" ? "End" : "Home");
    await expect(position).not.toHaveValue(before);
    await expect(back).toBeVisible();
    if (process.env.DUCTURA_SHOTS) await page.screenshot({ path: `${process.env.DUCTURA_SHOTS}/pogled-${phone ? 390 : 1440}.png` });
    await back.press("Enter");
    await expect(position).toHaveValue(before);
  });
}

// ZEL-REPLAY-PRODUCERS: a press on the timeline landed on the row that was sliding over it.
test("the rows of the unfolding record never lie over each other", async ({ page }) => {
  const { path } = await serveReplay(page, "teacher", await annotatedReplay());
  await page.goto(path);
  const story = page.locator("details[data-replay-story]");
  await expect(story).toBeVisible();
  // Unfold slowly and look on the way, where the row below still lies above the timeline.
  const onTheWay = await story.evaluate(async (details: HTMLDetailsElement) => {
    document.documentElement.style.setProperty("--motion-feedback", "3s");
    details.querySelector("summary")!.click();
    for (let frame = 0; frame < 4; frame++) await new Promise(requestAnimationFrame);
    return {
      above: details.nextElementSibling!.getBoundingClientRect().top < details.querySelector("#rp-timeline")!.getBoundingClientRect().top,
      overflow: getComputedStyle(details, "::details-content").overflowY,
    };
  });
  expect(onTheWay).toEqual({ above: true, overflow: "clip" });
  // Unfolded, it lets the legend picker out again.
  await expect.poll(() => story.evaluate((details) => getComputedStyle(details, "::details-content").overflowY)).toBe("visible");
});
