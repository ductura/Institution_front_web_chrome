// R-15: the student prepares for the defence on moments of their own record: tick, rehearse, open in the replay. At 1440 and 360 px,
// in both themes, by keyboard, and the ticks are there after a reload. Every person, text and time is invented.
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { axe, setTheme } from "./a11y/check";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const SHOTS = process.env.DEFENSE_SHOTS;
const span = (from: string, to: string) => ({ from: `2026-11-${from}:00.000Z`, to: `2026-11-${to}:00.000Z` });
const SUMMARY = {
  summaryFormat: "ductus-process-summary-v1",
  sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 2, items: [span("02T10:00", "02T10:20"), span("05T10:00", "05T12:00")] },
  pastes: { evidenceKind: "observed", listedAboveCharacters: 100, listed: [{ at: span("05T11:00", "05T11:00"), characters: 412, origin: "not_observed" }], smallerCount: 0 },
  gaps: { evidenceKind: "observed", items: [] }, recordState: "complete",
};
const VERSIONS = { versions: [{ kind: "submission", revision: 4, savedMinute: "2026-11-06T10:00:00.000Z", afterDeadline: false }], nextBeforeRevision: null };

for (const width of [1440, 360]) {
  test(`moments to rehearse, ${width} px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
    const server = generatedServer("puno");
    await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
    let fail = true;
    await page.route("**/api/v1/**", (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (path.endsWith("/process-summary")) return fail ? route.fulfill({ status: 503, json: { error: "unavailable" } }) : route.fulfill({ json: SUMMARY });
      if (req.method() === "GET" && path.endsWith("/versions")) return route.fulfill({ json: VERSIONS });
      const result = server.answer("student", req.method(), path);
      return result === "hang" ? undefined : route.fulfill(result);
    });
    const open = async () => {
      await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
      const skip = page.getByRole("button", { name: "Preskoči vodič" });
      await skip.waitFor({ state: "visible", timeout: 3000 }).then(() => skip.click(), () => undefined);
      if (width === 360) await page.locator('[data-student-dock=""] [data-dock="mentor"]').press("Enter");
      await page.getByRole("tab", { name: /^Rad/ }).press("Enter");
      await page.locator("summary").filter({ hasText: "Kostur za obranu" }).click();
      return page.getByRole("region", { name: "Trenuci iz Vašeg rada" });
    };
    let moments = await open();
    await moments.getByRole("button", { name: "Izdvoji trenutke" }).press("Enter");
    await expect(moments.getByText("Trenuci se trenutačno ne mogu izdvojiti.")).toBeVisible();
    fail = false;
    await moments.getByRole("button", { name: "Pokušaj ponovno" }).press("Enter");
    await expect(moments.getByRole("listitem")).toHaveCount(4);
    await moments.getByRole("checkbox", { name: "Zalijepljen tekst, 412 znakova" }).press("Space");
    await expect(moments.getByText("Uvježbano: 1 od 4")).toBeVisible();
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await moments.scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await axe(page, info, `r15-${width}-${theme}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/r15-${width}-${theme}.png` });
    }
    await expect(moments.getByRole("link", { name: /1\. predana verzija/ })).toHaveAttribute("href", /\/reprodukcija\?iz=history&verzija=4$/);
    await moments.getByRole("button", { name: /^Vježbaj: 1\. predana verzija/ }).press("Enter");
    const question = page.getByLabel("Pitanje za probu");
    await expect(question).toBeFocused();
    await expect(question.locator("option:checked")).toHaveText("Što ste htjeli postići prvom predanom verzijom?");
    await page.getByLabel("Trajanje", { exact: true }).selectOption("15");
    await expect(page.locator("[data-rehearsal-clock]")).toHaveText("Preostalo vrijeme: 15:00");
    moments = await open();
    await moments.getByRole("button", { name: "Izdvoji trenutke" }).click();
    await expect(moments.getByRole("checkbox", { name: "Zalijepljen tekst, 412 znakova" })).toBeChecked();
  });
}
