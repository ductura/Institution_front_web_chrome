// "Kako je rad nastao" on the page of the replay (R-7, R-44, R-116): the sessions, the chapters each worked on, what is known about
// a chapter and its replay. The record and every text in it are invented.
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
  return page.locator("[data-made]");
}

for (const role of ["student", "teacher"] as const) {
  test(`${role}: the chapters stand in the order of the work, under the sessions that worked on them`, async ({ page }) => {
    const made = await open(page, role);
    await expect(made.getByRole("rowheader")).toHaveText(["Uvod", "Teorijski okvir", "Metoda", "Rezultati", "Zaključak"]);
    await expect(made.locator("header li")).toContainText(["1 dan", "8 sesija", "60 promjena"]);
    // The words are the same for both roles.
    await made.getByRole("button", { name: "Uvod", exact: true }).click();
    await expect(made).toContainText("3 sesije, 10 promjena, ostalo");
    await made.getByRole("button", { name: "Zaključak", exact: true }).click();
    await expect(made).toContainText("2 sesije, 6 promjena, ostalo");
    await expect(made).toContainText("Započeto prije dijela „Rezultati”, koji u radu stoji ispred njega. Nastajalo u sesijama 3 i 8.");
    await expect(made.getByRole("gridcell", { name: /^Uvod, Sesija 3: 6 promjena, Upisano \d+/ })).toHaveCount(1);
  });
}

test("a chapter is replayed alone, its text is opened at the heading, and a cell opens its first change", async ({ page }) => {
  const made = await open(page, "teacher");
  const replay = page.locator("[data-rp-window]");
  const back = () => replay.getByRole("button", { name: /^(Natrag|Zatvori)/ }).first().click();
  await made.getByRole("button", { name: "Metoda", exact: true }).click();
  await made.getByRole("button", { name: "Reproduciraj poglavlje" }).click();
  await expect(replay).toBeVisible();
  await expect(replay.getByRole("button", { name: /Metoda/ }).first()).toBeVisible();
  await back();

  await made.getByRole("button", { name: "Rezultati", exact: true }).click();
  await made.getByRole("button", { name: "Otvori u tekstu" }).click();
  await expect(replay.locator("article").getByText("Rezultati", { exact: true })).toBeInViewport();
  await back();

  const cell = made.getByRole("button", { name: /^Zaključak, Sesija 3:/ });
  await cell.click();
  await expect(replay.getByRole("status").first()).toContainText("Promjena 28 od 60, izvor ove promjene: upisano Promjena 28: umetnuto 9 znakova");
  await back();
  await expect(cell).toBeFocused();
});

test("the keyboard walks from cell to cell and through the sessions, on a phone without a fault in both themes", async ({ page }, info) => {
  const made = await open(page, "student", 360);
  const first = made.getByRole("button", { name: /^Uvod, Sesija 3:/ });
  await made.getByRole("button", { name: "Uvod", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(made.getByRole("button", { name: /^Uvod, Sesija 7:/ })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(made.getByRole("button", { name: /^Rezultati, Sesija 7:/ })).toBeFocused();
  await made.locator("button[aria-pressed]").nth(3).click();
  await expect(made.getByRole("heading", { name: /^Sesija 4,/ })).toBeVisible();
  await made.getByRole("button", { name: "Sljedeća sesija" }).click();
  await expect(made.getByRole("heading", { name: /^Sesija 5,/ })).toBeVisible();
  await made.getByRole("button", { name: "Zaključak", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  for (const theme of ["dark", "light"] as const) {
    await setTheme(page, theme);
    await axe(page, info, `replay chapters 360 ${theme}`);
  }
});
