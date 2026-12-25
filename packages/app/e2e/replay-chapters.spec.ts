// "Poglavlja" beside "Sesije" under the paper (R-7, R-44, R-116): the order in which the chapters were made, their changes and
// sessions, how much of the text stands, and the replay of one chapter. The record and every text in it are invented.
import type { Page } from "@playwright/test";

import { buildRecordV4, type V4Edit, V4_DOCUMENT_ID, V4_START_JCS, v4Schema } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { axe, setTheme } from "./a11y/check";
import { filler } from "./fixtures/long-work";
import { serveReplay, type ReplayRole } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

test.setTimeout(60_000);

type State = Parameters<V4Edit>[0];
const id = (n: number) => `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, "0")}`;
const place = (state: State, n: number) => {
  let at = -1;
  state.doc.descendants((node, pos) => { if (node.attrs.nodeId === id(n)) at = pos; return at < 0; });
  return { at, node: state.doc.nodeAt(at)! };
};
const block = (type: string, n: number, text: string, before?: number): V4Edit => (state) =>
  state.tr.insert(before === undefined ? state.doc.content.size : place(state, before).at,
    v4Schema.nodes[type]!.create({ nodeId: id(n), ...(type === "heading" && { level: 1 }) }, v4Schema.text(text)));
const more = (n: number, words: number): V4Edit => (state) => { const { at, node } = place(state, n); return state.tr.insertText(" " + filler(words, n + words), at + node.nodeSize - 1); };
const cut = (n: number, part: number): V4Edit => (state) => { const { at, node } = place(state, n); return state.tr.delete(at + 1 + Math.floor(node.content.size * (1 - part)), at + node.nodeSize - 1); };
const swap = (n: number, words: number): V4Edit => (state) => { const { at, node } = place(state, n); return state.tr.insertText(filler(words, n + 40), at + node.nodeSize - 1 - Math.min(60, node.content.size), at + node.nodeSize - 1); };
const drop = (n: number): V4Edit => (state) => { const { at, node } = place(state, n); return state.tr.delete(at, at + node.nodeSize); };
const paste = (edit: V4Edit) => ({ source: "paste" as const, edit });

/** Five chapters: the theory was written first, the introduction later, and the conclusion before the results. */
async function chapterWork() {
  const [UVOD, TEORIJA, METODA, REZULTATI, KRAJ] = [10, 20, 30, 40, 50] as const;
  const built = await buildRecordV4([
    [block("heading", TEORIJA, "Teorijski okvir"), paste(block("paragraph", 21, filler(40, 21))), cut(21, 0.3), more(21, 25), block("paragraph", 22, filler(60, 22)), swap(22, 20)],
    [paste(more(22, 30)), more(22, 20), block("heading", METODA, "Metoda"), block("paragraph", 31, filler(50, 31)), cut(31, 0.2), more(31, 30)],
    [block("heading", UVOD, "Uvod", TEORIJA), block("paragraph", 11, filler(50, 11), TEORIJA), more(11, 20), cut(11, 0.5), more(11, 25), block("paragraph", 12, filler(30, 12), TEORIJA),
      block("heading", KRAJ, "Zaključak"), block("paragraph", 51, filler(35, 51)), more(51, 10)],
    [more(21, 30), cut(21, 0.1), swap(22, 25), more(22, 40)],
    [more(31, 40), more(31, 15), block("heading", REZULTATI, "Rezultati", KRAJ), block("paragraph", 41, filler(80, 41), KRAJ), paste(block("paragraph", 42, filler(60, 42), KRAJ)), cut(42, 0.3)],
    [swap(21, 12), cut(22, 0.2), more(41, 20), swap(41, 14), paste(more(42, 20)), more(42, 45)],
    [swap(11, 16), drop(12), more(11, 30), more(41, 40), swap(42, 30), more(42, 30)],
    [more(11, 18), more(51, 40), swap(51, 14), more(51, 40)],
  ]);
  return { workId: V4_DOCUMENT_ID, total: 0, record: { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} } };
}

async function open(page: Page, role: ReplayRole, width = 1440) {
  const { path } = await serveReplay(page, role, await chapterWork());
  await page.setViewportSize({ width, height: 900 });
  await page.goto(path);
  const close = page.getByRole("dialog", { name: "Reprodukcija cijelog rada" }).getByRole("button", { name: /^(Natrag|Zatvori)/ }).first();
  if (await close.isVisible().catch(() => false)) await close.click();
  await page.getByRole("tab", { name: "Poglavlja" }).click();
  return page.locator("[data-chapter-tracks]");
}

for (const role of ["student", "teacher"] as const) {
  test(`${role}: the chapters stand in the order of the work with the order they were made in`, async ({ page }) => {
    const view = await open(page, role);
    await expect(view.getByRole("listitem")).toHaveCount(5);
    await expect(view.getByRole("listitem").locator("b")).toHaveText(["Uvod", "Teorijski okvir", "Metoda", "Rezultati", "Zaključak"]);
    // The words are the same for both roles.
    await expect(view.getByRole("listitem").nth(0)).toContainText("3 sesije, 10 promjena");
    await expect(view.getByRole("listitem").nth(4)).toContainText("2 sesije, 6 promjena");
    await view.getByRole("button", { name: /^Zaključak/ }).click();
    await expect(view).toContainText("Započeto prije dijela „Rezultati”, koji u radu stoji ispred njega. Nastajalo u sesijama 3 i 8.");
  });
}

test("a chapter is replayed alone, and its text is opened at the heading", async ({ page }) => {
  const view = await open(page, "teacher");
  const replay = page.locator("[data-rp-window]");
  await view.getByRole("button", { name: "Reproduciraj: Metoda" }).click();
  await expect(replay).toBeVisible();
  await expect(replay.getByRole("button", { name: /Metoda/ }).first()).toBeVisible();
  await replay.getByRole("button", { name: /^(Natrag|Zatvori)/ }).first().click();

  await view.getByRole("button", { name: /^Rezultati/ }).click();
  await view.getByRole("button", { name: "Otvori u tekstu" }).click();
  await expect(replay.locator("article").getByText("Rezultati", { exact: true })).toBeInViewport();
});

test("the arrows move between the two views, and both are free of accessibility faults on a phone in both themes", async ({ page }, info) => {
  const view = await open(page, "student", 360);
  await page.getByRole("tab", { name: "Poglavlja" }).press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "Sesije" })).toBeFocused();
  await expect(view).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Poglavlja" })).toHaveAttribute("aria-selected", "true");
  await view.getByRole("button", { name: /^Zaključak/ }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  for (const theme of ["dark", "light"] as const) {
    await setTheme(page, theme);
    await axe(page, info, `replay chapters 360 ${theme}`);
  }
});
