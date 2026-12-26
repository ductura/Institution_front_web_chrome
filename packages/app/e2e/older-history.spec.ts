// R-65: the real student editor and history client, with invented versions on the fixture server.
import { openDraft } from "./fixtures/editor-draft";
import { expect, test } from "./fixtures/test";

for (const width of [360, 1440]) {
  test.describe(`Student version history at ${width}px`, () => {
    const mobile = width === 360;
    test.use({ viewport: { width, height: mobile ? 800 : 900 }, hasTouch: mobile, isMobile: mobile });

    test("loads older versions and reads the checkpoint on its local day", async ({ page }) => {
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
          const document = JSON.stringify({ schemaVersion: 2, nodes: [
            { type: "paragraph", children: [{ type: "text", text: paragraph }] },
          ] });
          return route.fulfill({ json: { revision: 2, document } });
        }
        if (!url.pathname.endsWith("/versions")) return route.fallback();
        if (!url.search) return route.fulfill({ json: {
          versions: [{ kind: "checkpoint", revision: 4, savedMinute: "2026-11-04T10:00:00.000Z" }],
          nextBeforeRevision: 4,
        } });
        older.push(url.pathname + url.search);
        // Same revision, different dates in Zagreb. Both instants fall on 2 November in UTC.
        return route.fulfill({ json: { versions: [
          { kind: "submission", revision: 2, savedMinute: "2026-11-02T23:00:00.000Z", afterDeadline: false },
          { kind: "checkpoint", revision: 2, savedMinute: "2026-11-02T22:59:00.000Z" },
        ], nextBeforeRevision: null } });
      });

      if (mobile) await page.locator('[data-student-dock=""] [data-dock="contents"]').tap();
      const rail = page.locator(mobile ? 'dialog[data-drawer-side="left"]' : 'aside[aria-label="Struktura rada"]');
      // Layout C in the mobile drawer opens a subpage. Desktop layout A expands a group.
      if (mobile) await rail.getByRole("button", { name: "Povijest rada", exact: true }).tap();
      else await rail.locator('details[data-rail-group="history"] > summary').click();
      const group = rail.locator(mobile ? '[data-rail-subpage="history"]' : 'details[data-rail-group="history"]');
      await group.locator('details[data-rail-section="history"] > summary', { hasText: "Povijest dokumenta" }).click();
      const history = group.locator("[data-version-history]");
      await expect(history.locator("[data-older-versions]")).toBeVisible();
      expect(older).toEqual([]);
      await history.getByRole("button", { name: "Učitaj starije verzije" }).click();
      await expect(history.locator("li button")).toHaveCount(3);
      expect(older).toEqual([expect.stringMatching(/\/versions\?beforeRevision=4$/)]);
      await expect(history.locator("[data-older-versions]")).toHaveCount(0);

      const day = history.getByRole("combobox", { name: "Dan spremanja ili predaje" });
      await day.selectOption({ label: "02.11.2026." });
      await expect(history.locator("li button")).toHaveText(["Verzija 2, 02.11.2026. u 23:59"]);
      await history.getByRole("button", { name: /^Verzija 2,/ }).click();
      await expect(history.getByRole("article")).toContainText(paragraph);
      expect(reads).toEqual([older[0]!.split("?")[0] + "/2"]);
      await day.selectOption({ label: "03.11.2026." });
      await expect(history.locator("li button")).toHaveText(["Predaja 2, 03.11.2026. u 00:00"]);
      await expect(history.getByRole("article")).toHaveCount(0);
    });
  });
}
