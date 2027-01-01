// GR-174: before handing in, the rehearsal says which required parts and which literature are missing, and
// never blocks. The work and every identifier are invented; the server is the VIZ "puno" scenario.
import AxeBuilder from "@axe-core/playwright";
import { setTheme } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { startWithEditorPanel } from "./open-editor-panel";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

const RULES = {
  wordMin: null, wordMax: null, minSources: 0, requiredSections: ["Metodologija"], citationStyle: "fpzg", font: null, size: null, spacing: null,
  facultyRules: { profileId: "fpzg-politologija-zavrsni", packageVersion: "1.0.0", citationStyle: "fpzg", rules: [] },
};
const SHOTS = process.env.SNIMKE;

for (const width of [1440, 820, 390]) {
  for (const theme of ["light", "dark"] as const) {
    test(`GR-174: nedostaje li dio ili literatura (${width} px, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const server = generatedServer("puno");
      await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
      await page.route("**/api/v1/**", (route) => {
        const req = route.request();
        const path = new URL(req.url()).pathname;
        if (path.endsWith("/format-rules/v3")) return route.fulfill({ json: RULES });
        const result = server.answer("student", req.method(), path, req.postData() ?? undefined);
        if (result === "hang") return undefined;
        return route.fulfill(result);
      });
      await startWithEditorPanel(page);
      await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
      await skipGuide(page);
      await setTheme(page, theme);
      if (width <= 640) await page.locator('[data-student-dock=""] [data-dock="mentor"]').click();
      else if (width <= 900) await page.getByRole("button", { name: "Mentor", exact: true }).click();
      await page.getByRole("tab", { name: /^Rad/ }).click();
      await page.getByRole("button", { name: "Proba predaje" }).click();
      const dialog = page.getByRole("dialog", { name: "Proba predaje" });
      const parts = dialog.getByRole("listitem").filter({ hasText: "Traženi dijelovi" });
      await expect(parts).toContainText("Nedostaje: Metodologija.");
      await expect(dialog.getByRole("listitem").filter({ hasText: "Literatura" }).last()).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).include("dialog[open]").disableRules(["label-content-name-mismatch"]).analyze();
      expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
      if (SHOTS) {
        await parts.evaluate((e) => e.scrollIntoView({ block: "center" }));
        await page.screenshot({ path: `${SHOTS}/potpunost-${width}-${theme}.png` });
      }
    });
  }
}
