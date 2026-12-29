// REP-4: the search index over the paragraph histories. Synthetic histories: invented filler text only.
import { describe, expect, it } from "vitest";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";

import { buildSearchIndex, fold, normalizeQuery, searchChapters, snippet } from "./search";

type Source = Extract<ParagraphHistoryEntry, { entry: "change" }>["source"];
const change = (index: number, before: string | null, after: string | null, removed: string, inserted: string, source: Source = "editor"): ParagraphHistoryEntry =>
  ({ entry: "change", index, kind: removed !== "" && inserted === "" ? "delete" : "insert", source, before, after, removed, inserted });

/** Types `text` one key at a time from change `first` on, as the record keeps it. */
function typing(first: number, text: string, start = ""): ParagraphHistoryEntry[] {
  // Every text is a slice of the whole: flat strings, as the record reads its stored text, not a chain of concatenations.
  const whole = start + text;
  const out: ParagraphHistoryEntry[] = [];
  let from = start.length;
  [...text].forEach((ch, i) => {
    out.push(change(first + i, i === 0 && start === "" ? null : whole.slice(0, from), whole.slice(0, from + ch.length), "", ch));
    from += ch.length;
  });
  return out;
}/** Takes the last `count` characters out one Backspace at a time from change `first` on. */
function backspacing(first: number, from: string, count: number): ParagraphHistoryEntry[] {
  const out: ParagraphHistoryEntry[] = [];
  let now = from;
  for (let i = 0; i < count; i++) { const gone = now.slice(-1); out.push(change(first + i, now, now.slice(0, -1), gone, "")); now = now.slice(0, -1); }
  return out;
}

describe("fold", () => {
  it("lowers case, drops accents, đ is d, white space is one space, and the length stays", () => {
    expect(fold("Određuje ČĆŽŠ đĐ\n\tx")).toBe("odreduje cczs dd  x");
    expect(fold("Određuje ČĆŽŠ đĐ\n\tx")).toHaveLength("Određuje ČĆŽŠ đĐ\n\tx".length);
    expect(normalizeQuery("  Što   je  ")).toBe("sto je");
    expect(normalizeQuery("   ")).toBe("");
  });
});

describe("buildSearchIndex", () => {
  it("finds typed words by the change that completed them, with accents and case ignored", () => {
    const index = buildSearchIndex(new Map([["a", typing(1, "Nešto određuje ishod.")]]), 99);
    const { total, hits } = index.search("ODREDUJE");
    expect(total).toBe(1);
    expect(hits[0]).toMatchObject({ kind: "added", blockId: "a", index: 1 + "Nešto određuje".length - 1 });
    expect(index.search("   ")).toEqual({ total: 0, hits: [] });
    expect(index.search("nema ga").total).toBe(0);
  });

  it("finds text that was taken out afterwards, deleted backward or forward, as removed", () => {
    const typed = typing(1, "Rečenica koja je očita.");
    const full = "Rečenica koja je očita.";
    const back = backspacing(100, full, 7); // takes out "očita." and the space before? 7 characters: " očita."
    const forward = [change(200, "xy ostatak", "y ostatak", "x", ""), change(201, "y ostatak", " ostatak", "y", "")];
    const { hits, total } = buildSearchIndex(new Map([["a", [...typed, ...back]], ["b", forward]]), 999).search("očit");
    expect(total).toBe(2);
    expect(hits.map((h) => [h.kind, h.blockId])).toEqual([["added", "a"], ["removed", "a"]]);
    // The Backspaces take out "očita." from the end: the match is broken by the third key, which takes out its last letter.
    expect(hits[1]).toMatchObject({ index: 102 });
    expect(hits[1]!.text).toBe("Rečenica koja je očit");
    expect(buildSearchIndex(new Map([["b", forward]]), 999).search("xy").hits[0]).toMatchObject({ kind: "removed", index: 200, text: "xy ostatak" });
  });

  it("reads only up to the cut", () => {
    const histories = new Map([["a", typing(1, "kasniji unos")]]);
    expect(buildSearchIndex(histories, 5).search("unos").total).toBe(0);
    expect(buildSearchIndex(histories, 12).search("unos").total).toBe(1);
    expect(buildSearchIndex(histories, 0).changes).toBe(0);
  });

  it("orders hits by change, removed before added within one change, and counts all while showing a few", () => {
    const histories = new Map([
      ["a", [change(5, "ab", "xb", "a", "x")]],
      ["b", [change(2, null, "aa", "", "aa")]],
    ]);
    const { total, hits } = buildSearchIndex(histories, 9).search("a");
    expect(total).toBe(2);
    expect(hits.map((h) => [h.index, h.kind])).toEqual([[2, "added"], [5, "removed"]]);
    expect(buildSearchIndex(histories, 9).search("a", 1)).toMatchObject({ total: 2, hits: [{ index: 2 }] });
    // One change that both takes out and puts in the word gives two hits, the removed one first.
    const swap = new Map([["a", [change(7, "ab", "ba", "ab", "ba")]]]);
    expect(buildSearchIndex(swap, 9).search("a").hits.map((h) => h.kind)).toEqual(["removed", "added"]);
  });

  it("finds a word where a later change completes it, even when the keys went in at different places", () => {
    const histories = new Map([["a", [change(1, null, "ab", "", "ab"), change(2, "ab", "xab", "", "x"), change(3, "xab", "xabc", "", "c")]]]);
    // "xc" never stands in the text; "abc" does after the last key, a change that touches it.
    expect(buildSearchIndex(histories, 9).search("xc").total).toBe(0);
    expect(buildSearchIndex(histories, 9).search("abc").hits.map((h) => h.index)).toEqual([3]);
    // A word corrected in the middle is found at the change that put its letters in (the prototype's rule), not only when typed in a row.
    const fixed = new Map([["a", [change(1, "odredjuje", "određuje", "dj", "đ")]]]);
    expect(buildSearchIndex(fixed, 9).search("određuje").hits).toMatchObject([{ kind: "added", index: 1 }]);
    expect(buildSearchIndex(fixed, 9).search("odredjuje").hits).toMatchObject([{ kind: "removed", index: 1 }]);
  });

  it("stays fast on a long work (thousands of changes) and finds one word among them", () => {
    const sentence = "Sintetična rečenica koja se ponavlja. ";
    const typed = typing(1, sentence.repeat(300) + "jedinstvenaRijec");
    const gone = backspacing(typed.length + 1, "x".repeat(2000), 2000);
    const histories = new Map<string, readonly ParagraphHistoryEntry[]>([["a", typed], ["b", gone]]);
    const started = performance.now();
    const index = buildSearchIndex(histories, 1_000_000);
    const first = index.search("jedinstvenarijec");
    const many = index.search("rečenica");
    const elapsed = performance.now() - started;
    expect(typed.length + gone.length).toBeGreaterThan(13000);
    expect(first.total).toBe(1);
    expect(first.hits[0]!.index).toBe(typed.length);
    expect(many.total).toBe(300);
    expect(many.hits).toHaveLength(200);
    expect(elapsed).toBeLessThan(1500);
  });
});

describe("snippet", () => {
  it("cuts around the match and says when the text goes on", () => {
    const text = `${"a".repeat(60)}ciljna${"b".repeat(60)}`;
    const s = snippet({ text, at: 60, len: 6 });
    expect(s).toMatchObject({ match: "ciljna", cutBefore: true, cutAfter: true });
    expect(s.before).toHaveLength(44);
    expect(s.after).toHaveLength(40);
    expect(snippet({ text: "kratko", at: 0, len: 3 })).toEqual({ before: "", match: "kra", after: "tko", cutBefore: false, cutAfter: false });
  });
});

it("numbers equal titles in document order without relabelling a nested or deleted paragraph", () => {
  const names = searchChapters([
    { label: "Bilješke", ids: new Set(["h1", "first", "child"]) },
    { label: "Sažetak", ids: new Set(["child"]) },
    { label: "BILJEŠKE", ids: new Set(["h2", "second"]) },
  ]);
  expect(names.get("first")).toBe("Bilješke (1 od 2)");
  expect(names.get("child")).toBe("Sažetak");
  expect(names.get("second")).toBe("BILJEŠKE (2 od 2)");
  expect(names.has("deleted")).toBe(false);
});
