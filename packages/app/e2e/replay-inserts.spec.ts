// A picture and a formula put into the work are named in the list of changes with their recorded values. The record and
// every text in it are invented.
import { buildRecordV4, type V4Edit, V4_DOCUMENT_ID, V4_START_JCS, v4Schema } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { axe, setTheme } from "./a11y/check";
import { serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

const id = (n: number) => `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, "0")}`;
const add = (type: string, n: number, attrs: object, text?: string): V4Edit => (state) =>
  state.tr.insert(state.doc.content.size, v4Schema.nodes[type]!.create({ nodeId: id(n), ...attrs }, text ? v4Schema.text(text) : undefined));
const picture = { attachmentId: id(90), attachmentSha256: "a".repeat(64), widthPercent: 100, align: "center", landscape: false, title: "Slika 1. Tlocrt vrta", source: "Izvor: izrada autora" };

for (const role of ["student", "teacher"] as const) {
  test(`${role}: an inserted picture and formula are named with what was recorded`, async ({ page }, info) => {
    const built = await buildRecordV4([[add("paragraph", 1, {}, "Vrt ima četiri gredice."), add("image", 2, picture), add("formula", 3, { tex: "P = a \\cdot b" })]]);
    const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 3,
      record: { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} } });
    const open = async (width: number) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const dialog = page.getByRole("dialog", { name: "Reprodukcija cijelog rada" }).getByRole("button", { name: /^(Natrag|Zatvori)/ }).first();
      if (await dialog.isVisible().catch(() => false)) await dialog.click();
      await page.getByRole("button", { name: /Reproduciraj cijeli rad/ }).first().click();
    };
    await open(1440);
    const replay = page.locator("[data-rp-window]");
    const track = replay.getByLabel("Položaj u zapisu");
    await track.press("End");
    await expect(track).toHaveAttribute("aria-valuetext", /dodana formula/i);
    await expect(replay.locator("code", { hasText: "P = a \\cdot b" }).first()).toBeVisible();
    await track.press("ArrowLeft");
    await expect(track).toHaveAttribute("aria-valuetext", /dodana slika/i);
    await expect(replay.getByText("Slika 1. Tlocrt vrta").last()).toBeVisible();
    await axe(page, info, "umetak");
    if (role === "teacher" && process.env.SNIMKE) {
      for (const theme of ["light", "dark"] as const) {
        for (const width of [1440, 820, 390]) {
          await open(width);
          await setTheme(page, theme);
          await track.press("End");
          await track.press("ArrowLeft");
          await expect(track).toHaveAttribute("aria-valuetext", /dodana slika/i);
          await page.screenshot({ path: `${process.env.SNIMKE}/umetak-${width}-${theme === "light" ? "svijetla" : "tamna"}.png` });
        }
      }
    }
  });
}
