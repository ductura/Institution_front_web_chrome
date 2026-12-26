import { buildRecordV3, V3_DOCUMENT_ID, V3_START_JCS, V3_SOURCE, type V3Edit } from "../../../src/client/replay-record/replay-record-v3.fixture";
import { serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

for (const role of ["student", "teacher"] as const) {
  for (const width of [360, 1440]) {
    test(`${role} follows a source removed twice in the same session at ${width}px`, async ({ page }) => {
      const add: V3Edit = s => s.tr.setDocAttribute("sources", [V3_SOURCE]);
      const remove: V3Edit = s => s.tr.setDocAttribute("sources", []);
      const { segments, head } = await buildRecordV3([[add, remove, add, remove]]);
      const { path } = await serveReplay(page, role, { workId: V3_DOCUMENT_ID, total: 4,
        record: { startDocument: V3_START_JCS, segments, head, resumeDocuments: {} } });
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.getByRole("button", { name: /^Dodani izvori,/ })).toHaveText("1");
      await page.getByText("Dodavanje i uklanjanje izvora", { exact: true }).click();
      const actions = page.getByRole("button", { name: /^Izvor 1 ·/ });
      await expect(actions).toHaveCount(4);
      await expect(actions.nth(1)).toHaveText("Izvor 1 · uklonjen · promjena 2");
      await expect(page.getByRole("listitem").filter({ hasText: V3_SOURCE.title })).toHaveCount(4);
      await actions.nth(1).click();
      await expect(page.locator("[data-rp-window]").getByLabel("Položaj u zapisu")).toHaveValue("2");
    });
  }
}

test("the verified source step remains reachable without a list of sessions", async ({ page }) => {
  const { segments, head } = await buildRecordV3([[
    s => s.tr.setDocAttribute("sources", [V3_SOURCE]),
  ]]);
  const { path } = await serveReplay(page, "student", { workId: V3_DOCUMENT_ID, total: 1, sessions: [],
    record: { startDocument: V3_START_JCS, segments, head, resumeDocuments: {} } });
  await page.goto(path);
  await expect(page.locator("[data-session-panel]")).toHaveCount(0);
  await page.getByText("Dodavanje i uklanjanje izvora", { exact: true }).click();
  await page.getByRole("button", { name: "Izvor 1 · dodan · promjena 1" }).click();
  await expect(page.locator("[data-rp-window]").getByLabel("Položaj u zapisu")).toHaveValue("1");
});
