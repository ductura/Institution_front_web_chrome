// R-65: the real student editor and history client, with invented versions on the fixture server.
import { openDraft } from "./fixtures/editor-draft";
import { expect, test } from "./fixtures/test";
import { fakeBlock, fakeDocument } from "../src/host/student/time-machine/fake-port";

for (const width of [360, 1440]) {
  test.describe(`Student version history at ${width}px`, () => {
    const mobile = width === 360;
    test.use({ viewport: { width, height: mobile ? 800 : 900 }, hasTouch: mobile, isMobile: mobile });

    test("loads older versions and reads one of them on its local day", async ({ page }) => {
      await openDraft(page);
      const older: string[] = [];
      const reads: string[] = [];
      const paragraph = "Ogledni tekst ranije verzije.";
      await page.route(/\/api\/v1\/works\/[^/]+\/versions(?:\/2|\?.*)?$/, route => {
        const request = route.request();
        const url = new URL(request.url());
        if (request.method() !== "GET") return route.fallback();
        if (url.pathname.endsWith("/versions/2")) {
          reads.push(url.pathname);
          const document = fakeDocument([fakeBlock(1, paragraph)]);
          return route.fulfill({ json: { revision: 2, document } });
        }
        if (!url.pathname.endsWith("/versions")) return route.fallback();
        if (!url.search) return route.fulfill({ json: {
          versions: [{ kind: "checkpoint", revision: 4, savedMinute: "2026-11-04T10:00:00.000Z" }],
          nextBeforeRevision: 4,
        } });
        older.push(url.pathname + url.search);
        // Different dates in Zagreb. Both instants fall on 2 November in UTC.
        return route.fulfill({ json: { versions: [
          { kind: "submission", revision: 2, savedMinute: "2026-11-02T23:00:00.000Z", afterDeadline: false },
          { kind: "checkpoint", revision: 1, savedMinute: "2026-11-02T22:59:00.000Z" },
        ], nextBeforeRevision: null } });
      });

      if (mobile) await page.locator('[data-student-dock=""] [data-dock="contents"]').tap();
      const rail = page.locator(mobile ? 'dialog[data-drawer-side="left"]' : 'aside[aria-label="Struktura rada"]');
      await rail.locator('[data-rail-open="history"]').press("Enter");
      // An opened version gives the window its own name, so it is found as the one dialog that holds the history.
      const window = page.getByRole("dialog").filter({ has: page.locator("[data-work-history]") });
      await expect(window).toHaveAccessibleName("Povijest rada");
      const versions = window.locator("li:not([data-import]) button");
      await expect(window.locator("[data-older-versions]")).toBeVisible();
      expect(older).toEqual([]);
      await window.getByRole("button", { name: "Učitaj starije verzije" }).press("Enter");
      await expect(window.locator("[data-older-versions]")).toHaveCount(0);
      expect(older).toEqual([expect.stringMatching(/\/versions\?beforeRevision=4$/)]);
      // The button is gone; the focus stays in the window, on what says that everything is there.
      await expect(window.getByText("Učitane su sve verzije.")).toBeFocused();
      await expect(versions).toHaveText([/^Predaja 1/, /^Verzija 4/, /^Verzija 1/]);

      const day = window.getByRole("combobox", { name: "Dan spremanja ili predaje" });
      await day.selectOption({ label: "02.11.2026." });
      await expect(versions).toHaveText([/^Verzija 1.*23:59/]);
      await day.selectOption({ label: "03.11.2026." });
      await expect(versions).toHaveText([/^Predaja 1.*00:00/]);
      const box = (await window.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      await versions.first().press("Enter");
      await window.getByRole("button", { name: "Tekst verzije" }).press("Enter");
      await expect(window).toContainText(paragraph);
      expect(new Set(reads)).toEqual(new Set([older[0]!.split("?")[0] + "/2"]));
    });
  });
}
