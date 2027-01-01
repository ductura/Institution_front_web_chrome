// ED-POB-25: "Proba predaje" shows Lekta's findings and the mentor's open comments in one place, and never
// blocks handing in. The work, its .docx and every identifier are invented; the server is the VIZ "puno" scenario.
import { startWithEditorPanel } from "./open-editor-panel";
import AxeBuilder from "@axe-core/playwright";
import { setTheme } from "./a11y/check";
import { expect, test } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { docxOf } from "../../lekta/ductura/docx-proba.mjs";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

const RULES = {
  wordMin: null, wordMax: null, minSources: 0, requiredSections: [], citationStyle: "fpzg", font: null, size: null, spacing: null,
  facultyRules: { profileId: "fpzg-politologija-zavrsni", packageVersion: "1.0.0", citationStyle: "fpzg", rules: [] },
};
const WORK = ["Uvod", "Ogledni odlomak tvrdi da se protok vode mjeri svaki sat (Horvat, 2020).", "Zaključak", "Literatura",
  "Novak, I. (2018). Ogledni naslov. Ogledni časopis, 2(1), 1-2."];
const SHOTS = process.env.SNIMKE;

for (const width of [1440, 820, 390]) {
  for (const theme of ["light", "dark"] as const) {
    test(`ED-POB-25: nalazi Lekte i komentari stoje zajedno (${width} px, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const server = generatedServer("puno");
      const docx = Buffer.from(await (await docxOf(WORK)).arrayBuffer());
      await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
      await page.route("**/api/v1/**", (route) => {
        const req = route.request();
        const path = new URL(req.url()).pathname;
        if (path.endsWith("/format-rules/v3")) return route.fulfill({ json: RULES });
        if (path.endsWith("/versions")) {
          return route.fulfill({ json: { versions: [{ kind: "checkpoint", revision: 2, savedMinute: "2026-11-04T09:30:00.000Z" }], nextBeforeRevision: null } });
        }
        if (path.endsWith("/export")) return route.fulfill({ body: docx, contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", headers: { "X-Export-Snapshot-Sha256": "a".repeat(64) } });
        const result = server.answer("student", req.method(), path, req.postData() ?? undefined);
        if (result === "hang") return undefined;
        return route.fulfill(result);
      });
      await startWithEditorPanel(page);
      await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
      await skipGuide(page);
      await setTheme(page, theme);
      // The check reads what the server has, so a change is made and confirmed first.
      const text = page.locator('.ProseMirror[contenteditable="true"]').first();
      await text.locator(":scope > p").last().click();
      await page.keyboard.press("End");
      await page.keyboard.type(" Ogledno.");
      await expect(page.locator('[aria-label="Stanje spremanja: Spremljeno na poslužitelju"]').first()).toBeAttached({ timeout: 20_000 });
      if (width <= 640) await page.locator('[data-student-dock=""] [data-dock="mentor"]').click();
      else if (width <= 900) await page.getByRole("button", { name: "Mentor", exact: true }).click();
      await page.getByRole("tab", { name: /^Rad/ }).click();
      await page.getByRole("button", { name: "Proba predaje" }).click();
      const dialog = page.getByRole("dialog", { name: "Proba predaje" });
      await expect(dialog.getByText("Komentari mentora", { exact: true })).toBeVisible();
      const lekta = dialog.locator("[data-lekta-docx]");
      await lekta.getByRole("button", { name: "Provjeri rad" }).click();
      await expect(lekta.locator("[data-lekta-finding]").first()).toBeVisible({ timeout: 30_000 });
      await expect(dialog.getByRole("button", { name: "Pregledaj izvoz" })).toBeEnabled();
      // Only the added card is scanned: the rows above it have their own spec (student-nuzno-predaja).
      const { violations } = await new AxeBuilder({ page }).include("[data-lekta-docx]").analyze();
      expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
      if (SHOTS) {
        await dialog.getByText("Komentari mentora", { exact: true }).evaluate((e) => e.scrollIntoView({ block: "start" }));
        await page.screenshot({ path: `${SHOTS}/spremno-${width}-${theme}.png` });
      }
    });
  }
}

test("ED-POB-25: kad se dio s Lektom ne učita, proba predaje i editor ostaju", async ({ page }) => {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const result = server.answer("student", req.method(), new URL(req.url()).pathname, req.postData() ?? undefined);
    return result === "hang" ? undefined : route.fulfill(result);
  });
  // Built files have no names to go by: the one holding the Lekta card is refused, as when it is gone.
  let refused = 0;
  await page.route("**/_next/static/chunks/*.js", async (route) => {
    const response = await route.fetch();
    if (!(await response.text()).includes("data-lekta-docx")) return route.fulfill({ response });
    refused += 1;
    return route.abort();
  });
  await startWithEditorPanel(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await skipGuide(page);
  await page.getByRole("tab", { name: /^Rad/ }).click();
  await page.getByRole("button", { name: "Proba predaje" }).click();
  const dialog = page.getByRole("dialog", { name: "Proba predaje" });
  await expect(dialog.getByText("Provjera rada u Lekti trenutačno nije dostupna.")).toBeVisible();
  await expect(dialog.getByText("Komentari mentora", { exact: true })).toBeVisible();
  await expect(page.locator(".ProseMirror").first()).toBeAttached();
  expect(refused).toBeGreaterThan(0);
});
