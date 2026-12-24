import { test, expect } from "./fixtures/test";
import { annotatedReplay, serveReplay } from "./fixtures/replay-annotations";

test.use({ hasTouch: true });
for (const role of ["student", "teacher"] as const) {
  test(role + ": follow a word into the shared player and return to the last session", async ({page}) => {
    const {path} = await serveReplay(page, role, await annotatedReplay());
    await page.setViewportSize(role === "student" ? {width:390, height:844} : {width:1440, height:900});
    await page.goto(path);
    const tracks = page.locator("[data-tracks]");
    const rows = tracks.locator("section");
    await expect(rows).toHaveCount(3);
    const start = rows.first().locator("button[aria-pressed]");
    await start.tap();
    await expect(start).toHaveAttribute("aria-pressed", "true");
    await rows.nth(1).locator("button[data-i]").first().tap();
    await expect(start).toHaveAttribute("aria-pressed", "false");
    await tracks.getByRole("button", {name:"Povijest rečenice"}).tap();
    await expect(tracks.getByRole("button", {name:"Zatvori povijest"})).toBeVisible();
    const jump = tracks.getByRole("button", {name:"Otvori od riječi"});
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
    await expect(tracks.locator("button[aria-current=step]")).toHaveCount(1);
    await expect(rows.last().locator("button[aria-current=step]")).toHaveCount(1);
    await expect(jump).toBeFocused();
  });
}
