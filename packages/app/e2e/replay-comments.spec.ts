// R-10: a comment stands in the replay with its paragraph before and after the revision, the same for the student and the
// teacher, by keyboard, at 1440 and 360 px, in both themes. Invented text only.
import { v4Start } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { axe, setTheme } from "./a11y/check";
import { annotatedReplay, OWN_TEXT, serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

const SHOTS = process.env.COMMENT_SHOTS;
const row = (thread: number, position: number, extra: object) => ({
  threadId: `aaaaaaaa-0000-4000-8000-00000000000${thread}`, commentId: `bbbbbbbb-0000-4000-8000-0000000000${thread}${position}`, position,
  authorRole: position === 1 ? "teacher" : "student", isOwn: false, anchor: null, state: "resolved", createdWindow: "2026-10-18T10:05:00.000Z", deletedWindow: null, ...extra,
});
const COMMENTS = [
  row(1, 1, { revision: 1, body: "Razradite ovu misao.", anchor: { nodeId: String(v4Start.firstChild!.attrs.nodeId), quote: OWN_TEXT, prefix: "", suffix: "", startHint: 0, endHint: OWN_TEXT.length } }),
  row(1, 2, { revision: 1, body: "Dopisao sam obrazloženje." }),
  row(2, 1, { revision: 3, body: "Rad je sada pregledniji.", state: "open" }),
];

for (const [role, width] of [["student", 360], ["teacher", 1440]] as const) {
  test(`${role} reads a comment with the paragraph before and after it`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
    const { path } = await serveReplay(page, role, await annotatedReplay(), "valid", [], COMMENTS);
    await page.goto(path + "?promjena=5");
    const pop = page.locator("[data-rp-window]");
    if (width === 360) await pop.locator("[data-rp-mobile-row]").press("Enter");
    await pop.getByRole("tab", { name: /^Oznake/ }).press("Enter");
    const list = pop.getByRole("region", { name: "Komentari" });
    await expect(list.getByRole("listitem")).toHaveCount(2);
    const first = list.getByRole("listitem").first();
    await expect(first).toContainText("Komentar nastavnika");
    await expect(first).toContainText("Riješen");
    await expect(first).toContainText("Dopisao sam obrazloženje.");
    await first.getByText("Odlomak prije i poslije dorade").press("Enter");
    await expect(first.locator("ins")).toContainText("Prvi dio prijedloga.");
    await expect(list.getByRole("listitem").nth(1)).toContainText("Uz cijeli rad");
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await axe(page, info, `r10-${role}-${theme}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/r10-${width}-${theme}.png` });
    }
    const at = pop.getByRole("slider").first();
    await first.getByRole("button", { name: /Komentar nastavnika/ }).press("Enter");
    await expect(at).toHaveAttribute("aria-valuetext", /1 od 5/);
    // On a phone a chosen place closes the drawer, so the reader sees the paper.
    if (width === 360) await pop.locator("[data-rp-mobile-row]").press("Enter");
    await first.getByRole("button", { name: "Pokaži zadnju promjenu odlomka, komentar 1" }).press("Enter");
    await expect(at).toHaveAttribute("aria-valuetext", /5 od 5/);
  });
}
