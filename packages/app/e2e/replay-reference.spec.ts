// "Kako je rad nastao" on the page of the replay (R-7, R-44, R-116): the sessions, the chapters each worked on, what is known about
// a chapter and its replay. The record and every text in it are invented.
import { createHash } from "node:crypto";
import type { Page } from "@playwright/test";

import { buildRecordV4, type V4Edit, type V4RecordedEdit, V4_DOCUMENT_ID, V4_START_JCS, v4Schema } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { settle } from "./a11y/check";
import { filler } from "./fixtures/long-work";
import { CITED_SOURCE, serveReplay, type ReplayRole } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

test.setTimeout(60_000);

type State = Parameters<V4Edit>[0];
const id = (n: number) => `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, "0")}`;
const place = (state: State, n: number) => {
  let at = -1;
  state.doc.descendants((node, pos) => { if (node.attrs.nodeId === id(n)) at = pos; return at < 0; });
  return { at, node: state.doc.nodeAt(at)! };
};
const words = (count: number, seed: number) => filler(count, seed).split(" ").slice(2).join(" ");
// Separate vocabulary for drafts that are removed in a later session, so that
// equal words from unrelated paragraphs do not cancel each other in the tally.
const draft = "privremena metodološka bilješka navodi pokazatelje praćenja medijskog sadržaja tijekom izborne kampanje pritom opisuje odabir uzorka jedinice analize odnosno vremensko ograničenje praćenja objava".split(" ");
const draftWords = (count: number) => draft.slice(0, count).join(" ");
const block = (type: "heading" | "paragraph", n: number, text: string, imported = false): V4Edit => (state) =>
  state.tr.insert(state.doc.content.size, v4Schema.nodes[type]!.create(
    { nodeId: id(n), ...(type === "heading" && { level: 1 }) },
    v4Schema.text(text, imported ? [v4Schema.marks.imported!.create()] : []),
  ));
const revise = (n: number, from: string, to: string): V4Edit => (state) => {
  const { at, node } = place(state, n);
  const offset = from ? node.textContent.indexOf(from) : node.content.size;
  if (offset < 0) throw new Error("Missing phrase in the synthetic chapter");
  return state.tr.insertText(to, at + 1 + offset, at + 1 + offset + from.length);
};
const more = (n: number, count: number): V4Edit => revise(n, "", " " + words(count, n + count));
const trim = (n: number, count: number): V4Edit => (state) => {
  const { at, node } = place(state, n);
  const text = node.textContent;
  const removed = " " + text.split(" ").slice(-count).join(" ");
  return state.tr.delete(at + 1 + text.length - removed.length, at + 1 + text.length);
};
const paste = (edit: V4Edit): V4RecordedEdit => ({ source: "paste", edit });
const campaign = "U izbornoj kampanji njegova je uloga dvostruka: prenosi poruke kandidata i postavlja pitanja koja građane zanimaju.";
const pastedSentence = "Lokalno novinarstvo temelj je javne rasprave u zajednici.";
const nextSentence = "Zato se u ovom radu promatra koliko su prostora dobile lokalne teme.";

/** An invented work across eleven sessions. Every edit runs through the evidence recorder. */
async function chapterWork() {
  const dates = ["10-19","10-21","10-24","11-02","11-03","11-09","11-15","11-16","11-22","11-24","11-26"];
  const minutes = [95,105,52,85,61,88,33,95,81,45,25];
  const startsAt = dates.flatMap((day, i) => {
    const at = Date.parse("2026-" + day + "T16:20:00.000Z");
    return [new Date(at).toISOString(), new Date(at + minutes[i]! * 60_000).toISOString()];
  });
  const sources = (count: number, edit?: V4Edit): V4Edit => (state) => (edit ? edit(state) : state.tr).setDocAttribute("sources", Array.from({ length: count }, (_, i) =>
    ({ ...CITED_SOURCE, id: `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb${i}`, title: "Ogledni izvor " + i })));
  const original = "Lokalno novinarstvo ovdje se razumije kao prostor javne rasprave u zajednici.";
  const importText = words(8, 31) + " " + draftWords(3);
  const importId = id(300);
  const importManifestSha256 = createHash("sha256").update(JSON.stringify({ importId, fileFormat: "docx", text: importText })).digest("hex");
  // The recorder's import binding writes the standard import event. The document has ordinary imported text.
  const importedMethods: V4RecordedEdit = {
    source: "unattributed", studioImport: { importId, importManifestSha256 },
    edit: block("paragraph", 31, importText, true),
  };
  const sessions: [V4RecordedEdit[], V4RecordedEdit[]][] = [
    [[block("heading", 10, "Uvod")], [block("paragraph", 11, words(27, 11)), block("paragraph", 12, draftWords(4))]],
    [[more(11, 8)], [block("heading", 20, "Teorijski okvir"), block("paragraph", 21, original), block("paragraph", 22, words(14, 22) + " " + draftWords(3)), sources(2)]],
    [[block("heading", 30, "Metodologija"), importedMethods], [block("paragraph", 32, words(4, 32))]],
    [[revise(21, "", " " + campaign), paste(revise(21, "", " " + pastedSentence))],
    [revise(21, "prenosi poruke", "širi"), sources(5, revise(21, "", " " + nextSentence))]],
    [[block("heading", 40, "Rezultati"), block("paragraph", 42, draftWords(5))], [block("paragraph", 41, words(15, 41)), trim(12, 1)]],
    [[more(41, 18)], [more(41, 12), trim(12, 2)]],
    [[more(41, 5)], [more(41, 3), trim(42, 2)]],
    [[revise(21, original, "Pojam novinarstva ovdje obuhvaća izvještavanje mjesnih redakcija i njihovu komunikaciju s publikom.")],
    [more(32, 4), trim(31, 2), more(41, 5), block("heading", 60, "Rasprava"), block("paragraph", 61, words(6, 61)), block("paragraph", 62, "Potrebna dopuna.")]],
    [[more(61, 15)], [paste(more(61, 9)), trim(42, 2), sources(6)]],
    [[more(11, 4)], [more(61, 3), trim(22, 2), block("heading", 50, "Zaključak"), block("paragraph", 51, words(4, 51))]],
    [[more(11, 2)], [more(51, 4), trim(62, 1)]],
  ];
  const plans = sessions.flat();
  const built = await buildRecordV4(plans, { startsAt });
  const suggestionSegment = 14;
  return { workId: V4_DOCUMENT_ID, total: plans.flat().length, sessions: sessions.map(() => 2), record: {
    startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {},
    suggestions: { [built.hashes[suggestionSegment]!]: {
      kind: "accepted_suggestion" as const, suggestionId: "11111111-2222-4333-8444-555555555555",
      authorRole: "teacher" as const, beforeRevision: suggestionSegment,
      anchor: { nodeId: id(21), quote: original, prefix: "", suffix: " " + campaign.replace("prenosi poruke", "širi"), startHint: 0, endHint: original.length },
    } },
  } };
}

async function open(page: Page, role: ReplayRole, width = 1440) {
  const { path } = await serveReplay(page, role, await chapterWork(), "valid", [14, 22], [16,16,16,20].map((revision,i)=>({
    threadId: `aaaaaaaa-0000-4000-8000-00000000000${i}`, commentId: `bbbbbbbb-0000-4000-8000-00000000000${i}`, position:1,
    revision, body:"Razradite ovu misao.",authorRole:"teacher",isOwn:false, anchor:null,state:"open",createdWindow:"2026-11-18T10:05:00.000Z",deletedWindow:null
  })));
  await page.setViewportSize({ width, height: 900 });
  await page.goto(path);
  const close = page.getByRole("dialog", { name: "Reprodukcija cijelog rada" }).getByRole("button", { name: /^(Natrag|Zatvori)/ }).first();
  if (await close.isVisible().catch(() => false)) await close.click();
  return page.locator("[data-made]");
}


test("dark replay aligns 11 sessions with the selected passage and its word position on desktop and mobile", async ({ page }) => {
  const made = await open(page, "teacher");
  await made.locator("button[aria-pressed]").nth(3).click();
  await expect(page.locator("#rp-session")).toHaveText("Sesija 4");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const scrubber = page.locator("[data-session-panel] input[type=range]");
  await scrubber.press("Home");
  await scrubber.press("ArrowRight");
  await scrubber.press("ArrowRight");
  const sheet = page.locator("[data-session-panel] [role=document]");
  await expect(sheet).toContainText(campaign);
  await expect(sheet).toContainText(pastedSentence);
  await expect(sheet).not.toContainText(nextSentence);
  await expect(page.getByRole("list", { name: "Ključni trenuci rada" }).getByRole("listitem")).toHaveCount(5);
  await expect(made).toContainText("39 dana");
  await expect(page.locator("[data-session-panel]")).toContainText("Riječ 24 od 39");
  await expect(scrubber).toHaveValue("24");
  await scrubber.blur();
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await page.mouse.move(0,0);
    await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0); });
    await settle(page);
    await expect(page.locator("[data-record-limits]")).toBeVisible();
    const rows = made.getByRole("row");
    await expect(rows).toHaveCount(6);
    for (const row of await rows.all()) {
      await expect(row).toHaveCSS("border-top-color", "rgb(57, 58, 56)");
      await expect(row.getByRole("gridcell").first()).toHaveCSS("border-inline-start-width", "0px");
    }
    const paper = page.locator("[data-session-panel] article.sheet");
    await expect(paper).toHaveAttribute("data-pages", width === 1440 ? "a4" : "paper");
    if (width === 1440) {
      await expect(paper).toHaveCSS("width", "794px");
      expect(await paper.evaluate(el => parseFloat(getComputedStyle(el).paddingLeft))).toBeGreaterThan(70);
    }
    await expect(page.locator("[data-shell]")).toHaveCSS("background-color", "rgb(25, 26, 26)");
    await expect(made).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (process.env.REPLAY_SHOTS) {
      await page.screenshot({ fullPage: true, path: process.env.REPLAY_SHOTS + "/replay-" + width + ".png" });
    }
  }
  await scrubber.press("ArrowLeft");
  await expect(scrubber).toHaveValue("16");
  await expect(sheet).not.toContainText(pastedSentence);
});

for (const role of ["teacher", "student"] as const) {
  test(role + " opens a work without recorded changes on the empty sheet", async ({ page }) => {
    const { path } = await serveReplay(page, role, {
      workId: V4_DOCUMENT_ID, total: 0,
      record: { startDocument: null, segments: [], head: null, resumeDocuments: {} },
    });
    await page.setViewportSize({ width: role === "teacher" ? 1440 : 360, height: 900 });
    await page.goto(path);
    const empty = page.locator("[data-empty-replay]");
    await expect(empty.getByRole("heading", { name: "Kako je rad nastao" })).toBeVisible();
    await expect(empty.locator("article.sheet")).toBeVisible();
    await expect(empty.locator("[data-moment], input[type=range], [data-node-id]")).toHaveCount(0);
    await expect(page.locator("[data-record-limits]")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
    if (process.env.REPLAY_SHOTS) {
      await page.screenshot({ fullPage: true, path: process.env.REPLAY_SHOTS + "/empty-" + role + ".png" });
    }
  });
}
