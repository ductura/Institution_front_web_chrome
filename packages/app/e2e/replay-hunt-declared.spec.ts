// R-42: a browser report can be on another paragraph between the two recorded states.
import { serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";
import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS, type V4Edit } from "../../../src/client/replay-record/replay-record-v4.fixture";

for (const [role, width] of [["student", 360], ["teacher", 1440]] as const) {
  test(`${role} sees the same limit on the recorded change in both paragraph searches`, async ({ page }) => {
    const first = (text: string): V4Edit => s => s.tr.insertText(text, s.doc.firstChild!.nodeSize - 1);
    const built = await buildRecordV4([[
      first("Knjižnica"),
      s => s.tr.split(s.doc.content.size - 1, 1, [{ type: s.schema.nodes.paragraph!, attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-000000000001" } }]),
      first(" u Zagrebu"),
    ], [
      s => s.tr.insertText("Drugi odlomak.", s.doc.content.size - 1),
      first(" prema anketi"), first(" ima"), first(" više čitatelja."),
    ]]);
    const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 7,
      record: { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {},
        stepsNotReceived: { [built.hashes[1]!]: { statedBy: "client" } } } });
    await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
    await page.goto(path + "?promjena=7");
    const pop = page.locator("[data-rp-window]");
    const paragraph = pop.locator("[data-open-paragraph]").first();
    const dialog = pop.locator("#rp-paragraph");
    const moment = dialog.locator("[data-find-moment]");
    const hunt = pop.locator("[data-hunt]");
    const report = "Dio koraka pisanja prije promjene 4 nije zaprimljen.";
    const limit = "Točan trenutak promjene nije poznat.";
    await paragraph.press("Enter");
    await moment.getByRole("button", { name: "Pronađi trenutak promjene" }).press("Enter");
    await moment.getByRole("button", { name: "Suzi izbor" }).press("Enter");
    for (let i = 0; i < 3 && await moment.locator("[data-state]").count(); i++) {
      const shown = await moment.locator("[data-state]").innerText();
      await moment.getByRole("button", { name: shown.includes("anketi") ? "Već je tu" : "Još nije tu" }).press("Enter");
    }
    const answer = moment.getByRole("status");
    await expect(answer).toContainText("Zabilježena promjena 5.");
    await expect(answer).toContainText(report);
    await expect(answer).toContainText(limit);
    await expect(answer).toContainText("Knjižnica u Zagrebu prema anketi");
    await moment.getByRole("button", { name: "Prikaži promjenu 5 u radu" }).press("Enter");
    await expect(pop.getByLabel("Položaj u zapisu")).toHaveAttribute("aria-valuetext", /^Promjena 5 od 7\b/);
    await paragraph.press("Enter");
    await dialog.getByRole("button", { name: "Označi dva mjesta na traci" }).press("Enter");
    await hunt.getByRole("button", { name: "Ovdje je već drukčiji" }).press("Enter");
    await pop.getByLabel("Položaj u zapisu").press("Home");
    const earlier = hunt.getByRole("button", { name: "Ovdje je još takav" });
    await earlier.press("Enter");
    for (let i = 0; i < 3 && await earlier.count(); i++) await earlier.press("Enter");
    const result = hunt.getByRole("status");
    await expect(result).toContainText("Zabilježena promjena 5.");
    await expect(result).toContainText(report);
    await expect(result).toContainText(limit);
    await expect(result).toContainText("Prije Knjižnica u Zagrebu");
    await expect(result).toContainText("Poslije Knjižnica u Zagrebu prema anketi");
    await page.keyboard.press("Escape");
    await expect(hunt).toHaveCount(0);
    await expect(pop).toBeVisible();
  });
}
