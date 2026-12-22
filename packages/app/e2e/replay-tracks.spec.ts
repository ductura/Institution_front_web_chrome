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
    await expect(player.getByLabel("Pomak kroz cijeli rad")).toHaveValue("2");
    // The session picker stands with the rows of the sessions, opened from the settings at every width.
    await player.getByRole("button", {name:"Postavke reprodukcije", exact:true}).tap();
    await player.getByRole("dialog", {name:"Postavke reprodukcije", exact:true}).getByRole("button", {name:"Prikaži", exact:true}).tap();
    await player.getByLabel("Prijeđi na sesiju").selectOption("3");
    await player.getByRole("button", {name:"Zatvori", exact:true}).first().tap();
    await expect(player).toBeHidden();
    await expect(tracks.locator("button[aria-current=step]")).toHaveCount(1);
    await expect(rows.last().locator("button[aria-current=step]")).toHaveCount(1);
    await expect(jump).toBeFocused();
  });
}
