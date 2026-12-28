// V19: "Priprema za obranu" asks as one of three members of an imagined committee, and as the assignment's own criteria.
// By keyboard, at 1440 and 360 px and in both themes. Every person and text is invented.
import { startWithEditorPanel } from "./open-editor-panel";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { axe, setTheme } from "./a11y/check";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const SHOTS = process.env.COMMITTEE_SHOTS;
const level = (label: string) => ({ label, descriptor: "" });

for (const width of [1440, 360]) {
  test(`the committee asks, ${width} px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
    const server = generatedServer("puno");
    await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
    const written: string[] = [];
    let rubric = { status: 503, body: { error: "unavailable" } as object };
    await page.route("**/api/v1/**", (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (req.method() !== "GET") written.push(path);
      if (path === `/api/v1/student/assignments/${T1}/rubric`) return route.fulfill({ status: rubric.status, json: rubric.body });
      const result = server.answer("student", req.method(), path);
      return result === "hang" ? undefined : route.fulfill(result);
    });
    await startWithEditorPanel(page);
    await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
    // The pinned panel can appear before the sheet. The first-visit tour starts only once the sheet is editable.
    await page.locator('.ProseMirror[contenteditable="true"]').first().waitFor();
    const tour = page.locator('[role="dialog"][aria-labelledby="tour-title"]');
    await tour.getByRole("button", { name: "Preskoči vodič" }).click();
    await expect(tour).toHaveCount(0);
    if (width === 360) await page.locator('[data-student-dock=""] [data-dock="mentor"]').press("Enter");
    await page.getByRole("tab", { name: /^Pomoćnik/ }).press("Enter");
    const defense = page.locator("[data-entry=defense]");
    await expect(defense).toBeVisible();
    await defense.focus();
    await expect(defense).toBeFocused();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Priprema za obranu" });
    const members = dialog.getByRole("group", { name: "Tko pita" });
    await expect(members.getByRole("button", { name: "Po poglavljima" })).toHaveAttribute("aria-pressed", "true");
    const before = written.length;

    // Criteria that cannot be read are said as such; choosing the member again reads them again.
    const reviewer = members.getByRole("button", { name: "Recenzent" });
    await reviewer.press("Enter");
    await expect(dialog.getByText("Kriteriji zadatka trenutačno nisu dostupni.")).toBeVisible();
    rubric = { status: 200, body: { version: 1, criteria: [{ id: "a", title: "Ogledni kriterij: jasnoća argumenta", levels: [level("Još ne"), level("Djelomično"), level("U cijelosti")] }] } };
    await members.getByRole("button", { name: "Metodolog" }).press("Enter");
    await expect(dialog.getByText("Što se iz tvojih podataka ne može zaključiti?")).toBeVisible();
    await expect(dialog.getByTestId("committee-criteria")).toHaveCount(0);
    await reviewer.press("Enter");
    await expect(dialog.getByTestId("committee-criteria")).toContainText("Ogledni kriterij: jasnoća argumenta");

    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await axe(page, info, `v19-${width}-${theme}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/v19-${width}-${theme}.png` });
    }
    // Practice only: nothing about it is sent.
    expect(written.slice(before).filter((path) => /rubric|interview|messages|defen|assistant/u.test(path))).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });
}
