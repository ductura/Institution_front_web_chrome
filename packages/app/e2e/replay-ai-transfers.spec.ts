import { expect, test } from "./fixtures/test";
import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS, type V4Edit } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { serveReplay } from "./fixtures/replay-annotations";

// R-9: a paragraph says which transfers the signed record holds, when each was recorded and the AI level of then.
const FIRST = "00000000-0000-4000-8000-0000000019f1", SECOND = "00000000-0000-4000-8000-0000000019f2";
const inserted = (aiTransferId: string, value: string) => ({
  source: "editor" as const, aiTransfer: { aiTransferId, aiTransferSha256: "a".repeat(64) },
  edit: ((state) => state.tr.insertText(value, state.doc.content.size - 1)) satisfies V4Edit,
});

for (const role of ["student", "teacher"] as const) {
  test(`${role}: beside the paragraph stand the recorded transfers, their time and level`, async ({ page }) => {
    const b = await buildRecordV4([
      [inserted(FIRST, " Prvi izmišljeni umetak.")],
      [inserted(SECOND, " Drugi izmišljeni umetak.")],
    ]);
    const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 2,
      record: { startDocument: V4_START_JCS, segments: b.segments, head: b.head, resumeDocuments: {} } });
    await page.route("**/api/v1/works/*/ai-transfers", r => r.fulfill({ json: { transfers: [
      { aiTransferId: FIRST, transferredAt: "2026-12-31T10:05:00.000Z", aiLevel: null },
      { aiTransferId: SECOND, transferredAt: "2026-12-31T10:20:00.000Z", aiLevel: { key: "uz_izjavu", nameHr: "AI uz izjavu" } },
    ] } }));
    await page.goto(path + "?promjena=2");
    const pop = page.locator("[data-rp-window]");
    await pop.locator("[data-open-paragraph]").first().click();
    const list = pop.locator("#rp-paragraph [data-ai-transfers]");
    await expect(list.getByRole("button")).toHaveCount(2);
    await expect(list.getByRole("button").first()).toContainText("11:05, razina AI-ja tada nije poznata");
    await expect(list.getByRole("button").last()).toContainText("11:20, razina AI-ja tada: AI uz izjavu");
    await list.getByRole("button").first().click();
    await expect(pop.getByLabel("Položaj u zapisu")).toHaveValue("1");
  });
}
