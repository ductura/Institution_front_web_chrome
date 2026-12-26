import { test, expect } from "./fixtures/test";
import { serveReplay } from "./fixtures/replay-annotations";
import { buildRecordV4, typeAtV4, V4_DOCUMENT_ID, V4_START_JCS } from "../../../src/client/replay-record/replay-record-v4.fixture";

/** What the replay's worker says to the page, or that no worker may start; under the page's own CSP, as built. */
const watch = (allowed: boolean) => {
  const Real = window.Worker;
  const said: string[] = [];
  Object.assign(window, { replaySaid: said });
  window.Worker = class extends Real {
    constructor(url: string | URL, options?: WorkerOptions) {
      if (!allowed) throw new Error("no worker in this browser");
      super(url, options);
      this.addEventListener("message", ({ data }) => { if (typeof data?.kind === "string") said.push(data.kind); });
    }
  };
};

// REPRO-BRZINA-WEB, PR B: the record is checked off the page, and on the page where no worker starts.
for (const role of ["student", "teacher"] as const) {
  for (const allowed of [true, false]) {
    test(`${role} plays a record checked ${allowed ? "in the worker" : "on the page"}`, async ({ page }) => {
      const r = await buildRecordV4([[typeAtV4(1, "Ogledni ")], [typeAtV4(9, "tekst")]]);
      const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 2,
        record: { startDocument: V4_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} } });
      await page.addInitScript(watch, allowed);
      await page.goto(path + "?promjena=1");
      const player = page.locator("[data-rp-window]");
      const sheet = player.getByRole("document");
      await expect(sheet).toContainText("Ogledni");
      await expect(sheet).not.toContainText("tekst");
      await player.getByLabel("Položaj u zapisu").press("End");
      await expect(sheet).toContainText("Ogledni tekst");
      const said = await page.evaluate(() => (window as unknown as { replaySaid: string[] }).replaySaid);
      expect(said.at(-1)).toBe(allowed ? "answer" : undefined);
    });
  }
}
