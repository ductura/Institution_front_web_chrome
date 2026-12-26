import { GOLDEN_IDS, goldenRecord } from "../../../src/client/replay-record/golden-records.fixture";
import { goldenSummary, serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

for (const id of GOLDEN_IDS) {
  test("both roles see the finished " + id + " work before and after reload", async ({ page }) => {
    test.setTimeout(90_000);
    const { record, paragraphs, sessions } = await goldenRecord(id);
    const { documentId, sequenceTo } = JSON.parse(record.segments.at(-1)!) as { documentId: string; sequenceTo: number };
    const summary = goldenSummary(id);
    const fixture = { workId: documentId, record, total: sequenceTo, projection: { sessions, summary } };
    const sheet = page.locator("[data-rp-window]").getByRole("document");
    let reference: string[] | undefined;
    for (const role of ["student", "teacher"] as const) {
      const { path } = await serveReplay(page, role, fixture);
      for (const reload of [false, true]) {
        const [first, summaryRead] = await Promise.all([
          page.waitForResponse(r => r.request().method() === "POST"
            && r.url().endsWith("/api/v1/evidence/replay") && r.request().postDataJSON().from === 0),
          page.waitForResponse("**/api/v1/process-summary"),
          reload ? page.reload() : page.goto(path + "?iz=history&verzija=" + record.segments.length),
        ]);
        expect((await first.json()).sessions).toEqual(sessions);
        const received = await summaryRead.json();
        expect(received).toEqual(summary);
        expect(received).toMatchObject({ recordState: "complete", gaps: { items: [] }, pastes: { listed: [], smallerCount: 0 } });
        await expect(sheet).toBeVisible({ timeout: 20_000 });
        const text = () => sheet.locator("p[data-node-id]").evaluateAll(nodes => nodes.map(node => {
          const copy = node.cloneNode(true) as HTMLElement;
          copy.querySelectorAll("[data-atom]").forEach(atom => atom.remove());
          return copy.textContent;
        }));
        await expect.poll(text).toEqual(paragraphs);
        if (id === "technical") {
          await expect(sheet.locator('[data-atom="inlineFormula"] math')).toBeVisible();
          await expect(sheet.locator("table th, table td")).toHaveText(["Masa", "Sila", "2", "19,6", "4", "39,2"]);
        }
        const blocks = await sheet.locator("[data-node-id]").allTextContents();
        reference ??= blocks;
        expect(blocks).toEqual(reference);
        if (id === "offline") {
          const player = page.locator("[data-rp-window]");
          await player.getByRole("tab", { name: /^Sesije/ }).click();
          const current = player.getByRole("tabpanel").locator('button[aria-current="step"]');
          await expect(current).toHaveAccessibleName(/^Sesija 1,.*manje od minute/);
        }
      }
    }
  });
}
