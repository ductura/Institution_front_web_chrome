// R-23 and R-32: the record as a text and a table under the replay, by keyboard, at 360 px, in both themes and on paper.
import { buildRecordV4, type V4Edit, V4_DOCUMENT_ID, V4_START_JCS, v4Schema } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { axe, setTheme, settle } from "./a11y/check";
import { annotatedReplay, OWN_TEXT, serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

const SHOTS = process.env.STORY_SHOTS;

for (const width of [1440, 360]) {
  test(`the student reads how the work came about as a table, ${width} px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
    const { path } = await serveReplay(page, "student", await annotatedReplay());
    await page.goto(path);
    const story = page.locator("details[data-replay-story]");
    await story.locator("summary").first().focus();
    await page.keyboard.press("Enter");
    await expect(story.getByText("5 promjena", { exact: false })).toBeVisible();
    // The reading and printing controls stand above the days: the checkbox, the two print buttons, then the only day, open from the start.
    for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
    const day = story.locator("details").first();
    await expect(day.locator("summary")).toBeFocused();
    await expect(day).toHaveAttribute("open", "");
    await page.keyboard.press("Enter");
    await expect(day).not.toHaveAttribute("open", "");
    await page.keyboard.press("Enter");
    const rows = story.getByRole("row");
    await expect(rows.filter({ hasText: OWN_TEXT })).toHaveCount(1);
    await expect(story.getByRole("rowheader").first()).toHaveText("1");
    const jump = story.getByRole("rowheader").first().getByRole("button");
    await jump.press("Enter");
    const replay = page.locator("[data-rp-window]");
    await expect(replay.getByRole("status").first()).toContainText("Promjena 1 od 5");
    await page.keyboard.press("Escape");
    await expect(jump).toBeFocused();
    await page.locator("details[data-record-limits] > summary").click();
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await axe(page, info, `replay-story-${width}-${theme}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/story-${width}-${theme}.png`, fullPage: true });
    }

    await setTheme(page, "dark");
    // On paper there is only the text: every day open, what the record does not see at the end, nothing of the page.
    await page.evaluate(() => { window.print = () => { document.body.dataset.printed = String(Number(document.body.dataset.printed ?? 0) + 1); }; });
    await story.getByRole("button", { name: "Ispiši", exact: true }).click();
    // A browser that never says the print window closed: pressing again still prints, on one sheet.
    await story.getByRole("button", { name: "Ispiši", exact: true }).click();
    await expect(page.locator("body")).toHaveAttribute("data-printed", "2");
    await expect(page.locator("[data-story-paper]")).toHaveCount(1);
    await page.emulateMedia({ media: "print" });
    await settle(page);
    const paper = page.locator("[data-story-paper]");
    await expect(paper).toBeVisible();
    await expect(paper.getByText("nije isto što i proces pisanja", { exact: false })).toBeVisible();
    await expect(paper.locator("thead").first()).toHaveCSS("display", "table-header-group");
    await expect(paper.locator("tbody td").first()).toHaveCSS("overflow-wrap", "break-word");
    const limits = paper.locator("details[data-record-limits]");
    await expect(limits).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(limits.locator("li").first()).toHaveCSS("color", "rgb(0, 0, 0)");
    const size = (el: Element) => getComputedStyle(el).fontSize;
    expect(await limits.locator("summary").evaluate(size)).toBe(await paper.locator("h2").first().evaluate(size));
    await expect(paper.getByText(OWN_TEXT)).toBeVisible();
    await expect(paper.locator("details[data-record-limits] ul").first()).toBeVisible();
    await expect(page.locator("main").first()).toBeHidden();
    if (SHOTS && width > 1000) await page.pdf({ path: `${SHOTS}/story.pdf`, format: "A4" });
    await page.emulateMedia({ media: "screen" });
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await expect(paper).toHaveCount(0);
    await expect(page.locator("main").first()).toBeVisible();
  });
}

// Both sessions start on 31 December in UTC, but in Zagreb the second starts in the new year.
const twoDays = async (second = "2026-12-31T23:30:00.000Z") => {
  const block = (n: number, type: "heading" | "paragraph", text: string): V4Edit => (state) =>
    state.tr.insert(state.doc.content.size, v4Schema.nodes[type]!.create({
      nodeId: `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, "0")}`, ...(type === "heading" && { level: 1 }),
    }, v4Schema.text(text)));
  const append = (text: string): V4Edit => (state) => state.tr.insertText(text, state.doc.content.size - 1);
  const built = await buildRecordV4([
    [block(1, "heading", "Zaključak"), block(2, "paragraph", "Lišće"), append(" se"), append(" razgradilo.")],
    [block(3, "heading", "Uvod"), block(4, "paragraph", "Vrt"), append(" smo"), append(" pratili.")],
  ], { writing: [{ at: "2026-12-31T22:30:00.000Z", sessionId: "prva" }, { at: second, sessionId: "druga" }] });
  return { workId: V4_DOCUMENT_ID, total: 12, record: { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} } };
};

for (const role of ["student", "teacher"] as const) {
  test(`${role} opens the last recorded change for a day or the start of its last row`, async ({ page }) => {
    const { path } = await serveReplay(page, role, await twoDays());
    await page.goto(path);
    const story = page.locator("details[data-replay-story]");
    await story.locator("summary").first().press("Enter");
    const replay = page.locator("[data-rp-window]");
    const sheet = replay.getByRole("document");
    const slider = replay.getByLabel("Položaj u zapisu");
    for (const [date, last] of [["31. 12. 2026.", 6], ["1. 1. 2027.", 12]] as const) {
      const summary = story.locator("details > summary").filter({ hasText: date });
      await summary.press("Enter");
      const table = story.getByRole("table", { name: date, exact: true });
      const row = table.getByRole("rowheader").last().getByRole("button");
      await row.press("Enter");
      await expect(slider).toHaveValue(String(last - 2));
      await expect(sheet).not.toContainText(last === 6 ? "Lišće se razgradilo." : "Vrt smo pratili.");
      await page.keyboard.press("Escape");
      await expect(row).toBeFocused();
      const end = story.getByRole("button", { name: `Otvori rad nakon posljednje zabilježene promjene za ${date}` });
      await end.press("Enter");
      await expect(slider).toHaveValue(String(last));
      await expect(sheet).toContainText("Lišće se razgradilo.");
      if (last === 6) await expect(sheet).not.toContainText("Uvod");
      else await expect(sheet).toContainText("Vrt smo pratili.");
      await page.keyboard.press("Escape");
      await expect(end).toBeFocused();
    }
  });
}

for (const role of ["student", "teacher"] as const) {
  test(`${role} opens the recorded state on a day without changes in Zagreb`, async ({ page }) => {
    const { path } = await serveReplay(page, role, await twoDays("2027-01-01T23:00:00.000Z"));
    await page.goto(path);
    const story = page.locator("details[data-replay-story]");
    await story.locator("summary").first().press("Enter");
    const day = story.getByLabel("Odaberi dan po zagrebačkom vremenu");
    await day.fill("2027-01-01");
    await expect(story.getByRole("status")).toContainText("Tog dana nema zabilježenih promjena. Posljednja je zabilježena 31. 12. 2026.");
    const jump = story.getByRole("button", { name: "Otvori rad do kraja odabranog dana u reprodukciji" });
    await jump.press("Enter");
    const replay = page.locator("[data-rp-window]");
    await expect(replay.getByLabel("Položaj u zapisu")).toHaveValue("6");
    await expect(replay.getByRole("document")).toContainText("Lišće se razgradilo.");
    await expect(replay.getByRole("document")).not.toContainText("Vrt");
    await page.keyboard.press("Escape");
    await expect(jump).toBeFocused();
    await day.clear();
    await expect(jump).toHaveCount(0);
  });
}
