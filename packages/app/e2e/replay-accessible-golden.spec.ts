import { goldenRecord } from "../../../src/client/replay-record/golden-records.fixture";
import { goldenSummary, serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

// The golden parity suite checks the finished work. Inspect the accessibility
// tree at intermediate keyboard positions here, without a screen reader.
for (const role of ["student", "teacher"] as const) {
  for (const id of ["dictated", "technical"] as const) {
    test(`${role}: the ${id} record exposes each keyboard position and its content`, async ({ page, browserName }) => {
      test.skip(browserName !== "chromium", "Provjera stabla pristupačnosti u Chromiumu");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize(role === "student" ? { width: 390, height: 844 } : { width: 1440, height: 900 });
      const { record, sessions } = await goldenRecord(id);
      const { documentId, sequenceTo } = JSON.parse(record.segments.at(-1)!) as { documentId: string; sequenceTo: number };
      const { path } = await serveReplay(page, role, {
        workId: documentId, record, total: sequenceTo, projection: { sessions, summary: goldenSummary(id) },
      });
      const start = id === "dictated" ? 1 : 3;
      await page.goto(`${path}?promjena=${start}`);
      const player = page.getByRole("dialog", { name: "Reprodukcija cijelog rada", exact: true });
      const sheet = player.getByRole("document");
      const slider = player.getByRole("slider", { name: "Položaj u zapisu" });
      const status = player.getByRole("status").filter({ hasText: "izvor ove promjene:" });
      await expect(sheet).toBeVisible();
      await expect(slider).toHaveValue(String(start));
      await slider.focus();

      const position = async (step: number, source: string) => {
        await expect(slider).toBeFocused();
        await expect(slider).toHaveAttribute("aria-valuetext", new RegExp(`^Promjena ${step} od ${sequenceTo}\\b`));
        await expect(status).toHaveAttribute("aria-live", "polite");
        const snapshot = await status.ariaSnapshot();
        expect(snapshot).toContain("- status");
        for (const label of [`Promjena ${step} od ${sequenceTo}`, "izvor ove promjene:", source]) {
          expect(snapshot).toContain(label);
        }
        return snapshot;
      };

      if (id === "dictated") {
        const first = "Ogledna izgovorena rečenica koja stiže odjednom.";
        const second = "Druga ogledna izgovorena rečenica.";
        const check = async (step: number) => {
          const label = await position(step, "unos bez pritiska tipke");
          expect(label).not.toMatch(/diktir|asistiv|lijepljen|zalijepljen|tipkano/i);
          const document = await sheet.ariaSnapshot();
          expect(document).toContain(first);
          if (step === 2) expect(document).toContain(second);
          else expect(document).not.toContain(second);
        };
        await check(1);
        await page.keyboard.press("ArrowRight");
        await check(2);
        await page.keyboard.press("ArrowLeft");
        await check(1);
      } else {
        await position(3, "upisano");
        expect(await sheet.ariaSnapshot()).toContain("Ogledni zakon glasi");
        await expect(sheet.locator("math")).toHaveCount(0);
        await page.keyboard.press("ArrowRight");
        await position(4, "izvor nije opažen");
        await expect(sheet.locator("math")).toBeVisible();
        await expect(sheet.getByRole("table")).toHaveCount(0);
        await page.keyboard.press("End");
        await position(sequenceTo, "izvor nije opažen");
        const table = await sheet.getByRole("table").ariaSnapshot();
        for (const header of ["Masa", "Sila"]) expect(table).toContain(`columnheader "${header}"`);
        for (const cell of ["2", "19,6", "4", "39,2"]) expect(table).toContain(`cell "${cell}"`);
        await page.keyboard.press("ArrowLeft");
        await position(sequenceTo - 1, "upisano");
        expect(await sheet.ariaSnapshot()).not.toContain('columnheader "Masa"');
        await expect(sheet.locator("math")).toBeVisible();
      }
    });
  }
}
