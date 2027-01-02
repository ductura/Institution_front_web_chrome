import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../scripts/forbidden-terms/terms";
import type { DocumentNode } from "@/domain/document";
import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { messagesEn } from "@/lib/i18n/messages.en";
import { messagesHr } from "@/lib/i18n/messages.hr";

import {
  replayBlockWith,
  annotationLabel,
  changeAt,
  changeSourceLabel,
  runEditOf,
  characters,
  damageWords,
  noReplayWords,
  describeChange,
  describeMove,
  movedSpan,
  fill,
  gapWords,
  historyRows,
  nearestStep,
  paragraphOption,
  stepsOf,
  timelineOf,
} from "./replay-view";

// DAN-537 (rb 261): the words of the replay view. Synthetic texts only.
const t = messagesHr.replay;

const strings = (value: unknown): string[] =>
  typeof value === "string" ? [value] : Object.values(value as Record<string, unknown>).flatMap(strings);

const change = (index: number, after: string | null, source: "editor" | "paste" = "editor", before: string | null = null): ParagraphHistoryEntry =>
  ({ entry: "change", index, kind: "insert", source, before, after, removed: "", inserted: "x" });

describe("replay words (DAN-537)", () => {
  it("no text of the replay names a forbidden term or a measure of time", () => {
    for (const text of [...strings(messagesHr.replay)]) {
      expect({ text, found: findForbiddenTerms(text, "hr") }).toEqual({ text, found: [] });
      // D-143, D-239: no clock, speed, duration or pause.
      expect(text).not.toMatch(/\d:\d|sekund|minut|\bsat[ia]?\b|brzin|tempo|trajanj|pauz|vrijeme/i);
    }
    for (const text of strings(messagesEn.replay)) {
      expect({ text, found: findForbiddenTerms(text, "en") }).toEqual({ text, found: [] });
      expect(text).not.toMatch(/\d:\d|second|minute|hour|speed|tempo|duration|pause|time/i);
    }
  });

  it("fills placeholders and groups numbers as the rest of the UI", () => {
    expect(fill("Promjena {n} od {total}", { n: 12, total: 1284 })).toBe("Promjena 12 od 1\u00a0284");
    expect(fill("{missing} ostaje", {})).toBe("{missing} ostaje");
  });

  it("counts characters as a reader does", () => {
    expect(characters("ab")).toBe(2);
    expect(characters("👍")).toBe(1);
  });

  it("describes a change with the agreeing Croatian forms", () => {
    expect(describeChange(12, "insert", [{ ordinal: 2, removed: "", inserted: "a" }]))
      .toBe("Promjena 12: umetnut 1 znak u odlomku 2.");
    expect(describeChange(3, "delete", [{ ordinal: 1, removed: "abc", inserted: "" }]))
      .toBe("Promjena 3: obrisana 3 znaka u odlomku 1.");
    expect(describeChange(4, "replace", [{ ordinal: 5, removed: "abcde", inserted: "x".repeat(11) }]))
      .toBe("Promjena 4: obrisano 5 znakova i umetnuto 11 znakova u odlomku 5.");
    expect(describeChange(5, "format", [{ ordinal: 1, removed: "", inserted: "" }]))
      .toBe("Promjena 5: promijenjeno oblikovanje u odlomku 1.");
    expect(describeChange(6, "structure", [{ ordinal: 2, removed: "", inserted: "" }]))
      .toBe("Promjena 6: promijenjena vrsta odlomka 2.");
    expect(describeChange(7, "insert", [
      { ordinal: 1, removed: "", inserted: "ab" },
      { ordinal: 2, removed: "", inserted: "c" },
    ])).toBe("Promjena 7: umetnuta 2 znaka u odlomku 1; umetnut 1 znak u odlomku 2.");
    expect(describeChange(8, "delete", [])).toBe("Promjena 8.");
    // A paragraph in neither text around the change is named as deleted, never "odlomak 0".
    expect(describeChange(9, "delete", [{ ordinal: null, removed: "abc", inserted: "" }]))
      .toBe("Promjena 9: obrisana 3 znaka u obrisanom odlomku.");
    expect(describeChange(10, "format", [{ ordinal: null, removed: "", inserted: "" }]))
      .toBe("Promjena 10: promijenjeno oblikovanje u obrisanom odlomku.");
    expect(describeChange(11, "structure", [{ ordinal: null, removed: "", inserted: "" }]))
      .toBe("Promjena 11: promijenjena vrsta obrisanog odlomka.");
  });

  it("names every gap and where it lets the reader go", () => {
    expect(gapWords("starts_later", 1)).toEqual({ text: t.gapStartsLater, note: null, target: 1 });
    expect(gapWords("resumed", 5)).toEqual({ text: fill(t.gapBetween, { a: 4, b: 5 }), note: t.gapResumed, target: 5 });
    expect(gapWords("resumed", 1)).toEqual({ text: fill(t.gapBefore, { b: 1 }), note: t.gapResumed, target: 1 });
    expect(gapWords("not_resumed", 4)).toEqual({ text: fill(t.gapStopped, { a: 3 }), note: t.gapStoppedNote, target: 3 });
    expect(gapWords("not_resumed", 1)).toEqual({ text: t.gapStoppedStart, note: t.gapStoppedNote, target: null });
  });

  // R-55, R-82: a period with no record is unknown. It is neither rest nor a sign of anything, and no cause is made up for it.
  it("says that every kind of gap is unknown, in both languages, and nothing more about it", () => {
    for (const [replay, unknown, verified] of [[messagesHr.replay, "nije poznato", "provjerenog teksta"], [messagesEn.replay, "not known", "verified text"]] as const) {
      const said = [replay.gapStartsLater, replay.gapBetween, replay.gapBefore, replay.gapStopped, replay.gapStoppedStart];
      expect(new Set(said).size).toBe(said.length);
      for (const text of said) {
        expect(text.toLowerCase()).toContain(unknown);
        expect(text).toMatch(/Nije poznato zašto|The reason for the/);
        expect(text).not.toMatch(/odmor|stank|mirov|sumnj|bez mreže|uređaj|pause|rest\b|suspic|offline|device/i);
      }
      // The text after a resumed gap is the verified document; it is never put down to a recorded change.
      expect(replay.gapResumed).toContain(verified);
    }
  });

  // R-203: no answer and an answer "not now" are two texts, and neither calls the record damaged or offers another way to submit.
  it("tells a lost connection from a server that cannot answer now, and both from a damaged record", () => {
    expect(noReplayWords({ kind: "unavailable", cause: "offline" }, "drugo")).toBe(t.offline);
    expect(noReplayWords({ kind: "unavailable", cause: "later" }, "drugo")).toBe(t.unavailable);
    expect(noReplayWords({ kind: "unavailable" }, "drugo")).toBe("drugo");
    expect(noReplayWords({ kind: "damaged", part: null, parts: 1 }, "drugo")).toBe(t.damaged);
    for (const text of [t.offline, t.unavailable]) expect(text).not.toMatch(/ne slaže|provjer(om|a )|pokvaren|ošteć|zamjensk|pred(aj|at)/i);
  });

  // R-73: a record that does not agree is neither a lost connection nor a sign about the writer.
  it("names the first disagreeing part only when it is known, and says nothing about the writer", () => {
    expect(damageWords({ kind: "damaged", part: 2, parts: 5 })).toBe(`${t.damaged} Prvo neslaganje je u dijelu 2 od 5.`);
    expect(damageWords({ kind: "damaged", part: null, parts: 5 })).toBe(t.damaged);
    expect(damageWords({ kind: "damaged", part: 1, parts: 1 })).toBe(t.damaged);
    for (const text of [t.damaged, messagesEn.replay.damaged]) {
      expect(text).not.toMatch(/mrež|vez[aeu]\b|krivotvor|promijenio|sumnj|network|connection|forg|suspic/i);
    }
  });

  it("steps through every position, or the paragraph's changes and the resumed gaps after its first", () => {
    expect(stepsOf(3, null)).toEqual([0, 1, 2, 3]);
    const history = [change(2, "a"), { entry: "gap", gap: "resumed", beforeIndex: 4 } as const, change(5, "b")];
    expect(stepsOf(9, history)).toEqual([2, 4, 5]);
    // A gap before the paragraph's first change, or one it changed right after, adds no step.
    expect(stepsOf(9, [{ entry: "gap", gap: "resumed", beforeIndex: 1 }, change(2, "a"),
      { entry: "gap", gap: "resumed", beforeIndex: 5 }, change(5, "b")])).toEqual([2, 5]);
    expect(stepsOf(9, [{ entry: "gap", gap: "resumed", beforeIndex: 3 }])).toEqual([]);
    expect(nearestStep([2, 5], 4)).toBe(0);
    expect(nearestStep([2, 5], 5)).toBe(1);
    expect(nearestStep([2, 5], 1)).toBe(0);
  });

  it("shows the current, previous and first versions with the gaps between, newest first", () => {
    const history: ParagraphHistoryEntry[] = [
      change(1, "A"),
      change(2, "AB", "paste", "A"),
      // The verified document resumed from holds the paragraph as it was before the gap.
      { entry: "gap", gap: "resumed", beforeIndex: 3 },
      change(3, "ABC", "editor", "AB"),
      change(4, null, "editor", "ABC"),
    ];
    expect(historyRows(history, 0)).toEqual([]);
    expect(historyRows(history, 4)).toEqual([
      { row: "version", label: "Sadašnja (promjena 4)", text: t.historyDeleted, replacedBy: t.historyNotYet, source: "upisano", event: { index: 4, source: "editor" } },
      { row: "version", label: "Prethodna (promjena 3)", text: "„ABC”", replacedBy: "promjena 4", source: "upisano", event: { index: 3, source: "editor" } },
      { row: "gap", text: fill(t.gapBetween, { a: 2, b: 3 }) },
      { row: "version", label: "Prva zabilježena (promjena 1)", text: "„A”", replacedBy: "promjena 2", source: "upisano", event: { index: 1, source: "editor" } },
    ]);
    // Up to change 2 the paragraph has two versions and no gap yet.
    expect(historyRows(history, 2).map((row) => (row.row === "version" ? row.label : row.text))).toEqual([
      "Sadašnja (promjena 2)",
      "Prva zabilježena (promjena 1)",
    ]);
    expect(historyRows(history, 2)[0]).toMatchObject({ source: t.sources.paste });
  });

  it("shows where the record stopped at the last change it replays", () => {
    const history: ParagraphHistoryEntry[] = [change(1, "A"), { entry: "gap", gap: "not_resumed", beforeIndex: 2 }];
    expect(historyRows(history, 1)[0]).toEqual({ row: "gap", text: fill(t.gapStopped, { a: 1 }) });
  });

  it("says a version was replaced inside a resumed gap, and shows the verified text after it", () => {
    const history: ParagraphHistoryEntry[] = [
      change(1, "Staro"),
      { entry: "gap", gap: "resumed", beforeIndex: 2 },
      change(2, "Novo!", "editor", "Novo"),
    ];
    expect(historyRows(history, 2)).toEqual([
      { row: "version", label: "Sadašnja (promjena 2)", text: "„Novo!”", replacedBy: t.historyNotYet, source: "upisano", event: { index: 2, source: "editor" } },
      { row: "version", label: "Iz provjerenog nastavka (prije promjene 2)", text: "„Novo”", replacedBy: "promjena 2", source: t.historyUnobserved },
      { row: "gap", text: fill(t.gapBetween, { a: 1, b: 2 }) },
      { row: "version", label: "Prva zabilježena (promjena 1)", text: "„Staro”", replacedBy: t.historyInGap, source: "upisano", event: { index: 1, source: "editor" } },
    ]);
  });

  it("keeps the verified text a change deleted right after a resumed gap", () => {
    const history: ParagraphHistoryEntry[] = [
      { entry: "gap", gap: "resumed", beforeIndex: 2 },
      change(2, null, "editor", "Tekst iz nastavka."),
    ];
    expect(historyRows(history, 2)).toEqual([
      { row: "version", label: "Sadašnja (promjena 2)", text: t.historyDeleted, replacedBy: t.historyNotYet, source: "upisano", event: { index: 2, source: "editor" } },
      { row: "version", label: "Iz provjerenog nastavka (prije promjene 2)", text: "„Tekst iz nastavka.”", replacedBy: "promjena 2", source: t.historyUnobserved },
      { row: "gap", text: fill(t.gapBetween, { a: 1, b: 2 }) },
    ]);
  });

  it("shows the verified text after a gap for a paragraph no later change touched", () => {
    const history: ParagraphHistoryEntry[] = [change(1, "Staro"), { entry: "gap", gap: "resumed", beforeIndex: 2 }];
    expect(historyRows(history, 3, "Novo")).toEqual([
      { row: "version", label: t.historyResumedNow, text: "„Novo”", replacedBy: t.historyNotYet, source: t.historyUnobserved },
      { row: "gap", text: fill(t.gapBetween, { a: 1, b: 2 }) },
      { row: "version", label: "Prva zabilježena (promjena 1)", text: "„Staro”", replacedBy: t.historyInGap, source: "upisano", event: { index: 1, source: "editor" } },
    ]);
    // Unchanged across the gap: the version of change 1 is still the current one.
    expect(historyRows(history, 3, "Staro")[1]).toMatchObject({ label: "Sadašnja (promjena 1)", replacedBy: t.historyNotYet });
  });

  it("lets one paragraph's replay reach its verified text after a gap", () => {
    // Changes 2 and 3 touch another paragraph; chosen at change 3, the paragraph stands at the gap.
    const history: ParagraphHistoryEntry[] = [change(1, "Staro"), { entry: "gap", gap: "resumed", beforeIndex: 2 }];
    const steps = stepsOf(3, history);
    expect(steps).toEqual([1, 2]);
    const at = steps[nearestStep(steps, 3)]!;
    expect(at).toBe(2);
    expect(historyRows(history, at, "Novo")[0]).toMatchObject({ label: t.historyResumedNow, text: "„Novo”" });
  });

  // One row per line: a version as "label | text | replaced by | source", a gap as "— text".
  const brief = (rows: ReturnType<typeof historyRows>) =>
    rows.map((row) => (row.row === "gap" ? `— ${row.text}` : `${row.label} | ${row.text} | ${row.replacedBy} | ${row.source}`));
  const stopped = (a: number) => `— ${fill(t.gapStopped, { a })}`;
  const between = (a: number, b: number) => `— ${fill(t.gapBetween, { a, b })}`;

  it.each<{ name: string; history: ParagraphHistoryEntry[]; at: number; current?: string | null; rows: string[] }>([
    {
      name: "K1 no gap: each version is replaced by the next change",
      history: [change(1, "A"), change(2, "AB", "editor", "A"), change(3, "ABC", "editor", "AB")],
      at: 3,
      current: "ABC",
      rows: [
        `Sadašnja (promjena 3) | „ABC” | ${t.historyNotYet} | upisano`,
        "Prethodna (promjena 2) | „AB” | promjena 3 | upisano",
        "Prva zabilježena (promjena 1) | „A” | promjena 2 | upisano",
      ],
    },
    {
      name: "K2 the record stops at the last change it replays",
      history: [change(1, "A"), change(3, "AB", "editor", "A"), { entry: "gap", gap: "not_resumed", beforeIndex: 4 }],
      at: 3,
      current: "AB",
      rows: [stopped(3), `Sadašnja (promjena 3) | „AB” | ${t.historyNotYet} | upisano`, "Prva zabilježena (promjena 1) | „A” | promjena 3 | upisano"],
    },
    {
      name: "K2 the record stops after a change of another paragraph",
      history: [change(1, "A"), { entry: "gap", gap: "not_resumed", beforeIndex: 4 }],
      at: 3,
      current: "A",
      rows: [stopped(3), `Sadašnja (promjena 1) | „A” | ${t.historyNotYet} | upisano`],
    },
    {
      name: "K2 one paragraph replayed: the stop shows at its last change",
      history: [change(1, "A"), { entry: "gap", gap: "not_resumed", beforeIndex: 4 }],
      at: 1,
      current: "A",
      rows: [stopped(3), `Sadašnja (promjena 1) | „A” | ${t.historyNotYet} | upisano`],
    },
    {
      name: "K2 before a later change of the paragraph, the stop is not shown yet",
      history: [change(1, "A"), change(3, "AB", "editor", "A"), { entry: "gap", gap: "not_resumed", beforeIndex: 4 }],
      at: 2,
      current: "A",
      rows: [`Sadašnja (promjena 1) | „A” | ${t.historyNotYet} | upisano`],
    },
    {
      name: "K3 a replacement inside a resumed gap is not credited to the next change",
      history: [change(1, "Staro"), { entry: "gap", gap: "resumed", beforeIndex: 2 }, change(2, "Novo!", "editor", "Novo")],
      at: 2,
      current: "Novo!",
      rows: [
        `Sadašnja (promjena 2) | „Novo!” | ${t.historyNotYet} | upisano`,
        `Iz provjerenog nastavka (prije promjene 2) | „Novo” | promjena 2 | ${t.historyUnobserved}`,
        between(1, 2),
        `Prva zabilježena (promjena 1) | „Staro” | ${t.historyInGap} | upisano`,
      ],
    },
    {
      name: "K4 a deletion right after the resumption keeps the verified text",
      history: [change(1, "Staro"), { entry: "gap", gap: "resumed", beforeIndex: 2 }, change(2, null, "editor", "Iz nastavka.")],
      at: 2,
      current: null,
      rows: [
        `Sadašnja (promjena 2) | ${t.historyDeleted} | ${t.historyNotYet} | upisano`,
        `Iz provjerenog nastavka (prije promjene 2) | „Iz nastavka.” | promjena 2 | ${t.historyUnobserved}`,
        between(1, 2),
        `Prva zabilježena (promjena 1) | „Staro” | ${t.historyInGap} | upisano`,
      ],
    },
    {
      name: "K5 a late start, a resumed gap the text survived, and a stop",
      history: [
        { entry: "gap", gap: "starts_later", beforeIndex: 1 },
        change(1, "A", "paste"),
        { entry: "gap", gap: "resumed", beforeIndex: 3 },
        change(3, "AB", "editor", "A"),
        { entry: "gap", gap: "not_resumed", beforeIndex: 5 },
      ],
      at: 4,
      current: "AB",
      rows: [
        stopped(4),
        `Sadašnja (promjena 3) | „AB” | ${t.historyNotYet} | upisano`,
        between(2, 3),
        `Prva zabilježena (promjena 1) | „A” | promjena 3 | ${t.sources.paste}`,
        `— ${t.gapStartsLater}`,
      ],
    },
    {
      name: "K5 two resumed gaps in a row, with the text replaced inside them",
      history: [
        change(1, "A"),
        { entry: "gap", gap: "resumed", beforeIndex: 2 },
        { entry: "gap", gap: "resumed", beforeIndex: 3 },
        change(3, "XY", "editor", "X"),
      ],
      at: 3,
      current: "XY",
      rows: [
        `Sadašnja (promjena 3) | „XY” | ${t.historyNotYet} | upisano`,
        `Iz provjerenog nastavka (prije promjene 3) | „X” | promjena 3 | ${t.historyUnobserved}`,
        between(2, 3),
        between(1, 2),
        `Prva zabilježena (promjena 1) | „A” | ${t.historyInGap} | upisano`,
      ],
    },
    {
      name: "K6 a paragraph made right after the resumption has no verified text before it",
      history: [{ entry: "gap", gap: "resumed", beforeIndex: 2 }, change(2, "Novi")],
      at: 2,
      current: "Novi",
      rows: [`Sadašnja (promjena 2) | „Novi” | ${t.historyNotYet} | upisano`, between(1, 2)],
    },
    {
      name: "K7 a gap after the current version: replaced inside it",
      history: [change(1, "Staro"), { entry: "gap", gap: "resumed", beforeIndex: 2 }],
      at: 3,
      current: "Novo",
      rows: [
        `${t.historyResumedNow} | „Novo” | ${t.historyNotYet} | ${t.historyUnobserved}`,
        between(1, 2),
        `Prva zabilježena (promjena 1) | „Staro” | ${t.historyInGap} | upisano`,
      ],
    },
    {
      name: "K7 a gap after the current version: unchanged by it",
      history: [change(1, "Staro"), { entry: "gap", gap: "resumed", beforeIndex: 2 }],
      at: 3,
      current: "Staro",
      rows: [between(1, 2), `Sadašnja (promjena 1) | „Staro” | ${t.historyNotYet} | upisano`],
    },
    {
      name: "K8 before the paragraph's first change: no history",
      history: [{ entry: "gap", gap: "starts_later", beforeIndex: 1 }, change(2, "A")],
      at: 1,
      current: null,
      rows: [],
    },
    { name: "K8 position 0", history: [change(1, "A")], at: 0, current: null, rows: [] },
  ])("lists the paragraph history in every class of input: $name", ({ history, at, current, rows }) => {
    expect(brief(historyRows(history, at, current))).toEqual(rows);
  });

  it("names a paragraph by its place and the start of its text", () => {
    const node = (text: string): DocumentNode =>
      ({ type: "paragraph", id: "p", children: [{ type: "text", text, marks: [] }] }) as unknown as DocumentNode;
    expect(paragraphOption(2, node("  Kratko.  "))).toBe("Odlomak 2: Kratko.");
    const long = paragraphOption(1, node(`${"a".repeat(59)} ${"b".repeat(10)}`));
    expect(long).toBe(`Odlomak 1: ${"a".repeat(59)}…`);
  });
});

describe("timelineOf and changeAt (Timeline positions)", () => {
  it("keeps a paragraph with one change playable: the start plus that change", () => {
    expect(timelineOf(false, [4], 4, 0)).toEqual({ total: 1, value: 1 });
    expect(timelineOf(false, [4], 0, 0)).toEqual({ total: 1, value: 0 });
    expect(changeAt(false, [4], 0)).toBe(0);
    expect(changeAt(false, [4], 1)).toBe(4);
  });

  it("counts every change of a larger paragraph scope and of the whole text", () => {
    expect(timelineOf(false, [2, 5, 7], 5, 1)).toEqual({ total: 3, value: 2 });
    expect(changeAt(false, [2, 5, 7], 3)).toBe(7);
    expect(timelineOf(true, [0, 1, 2, 3], 2, 2)).toEqual({ total: 3, value: 2 });
    expect(changeAt(true, [0, 1, 2, 3], 3)).toBe(3);
    expect(changeAt(true, [0, 1], 9)).toBeNull();
  });
});

describe("word by word edit (reprodukcija)", () => {
  it("places removed and inserted where the change stands", async () => {
    const { editOf, splitByEdit } = await import("./replay-view");
    const edit = editOf("Odlomak A lorem.X", "Odlomak Alomak B", "Odlomak Alomak B");
    expect(edit).toEqual({ start: 9, removed: " lorem.X", inserted: "lomak B" });
    expect(splitByEdit("Odlomak Alomak B", 0, edit!, false).pieces).toEqual([
      { text: "Odlomak A", kind: "plain" }, { text: " lorem.X", kind: "removed" }, { text: "lomak B", kind: "inserted" },
    ]);
  });

  it("shows a pure insertion and a pure deletion, and nothing when the text does not match", async () => {
    const { editOf, splitByEdit } = await import("./replay-view");
    expect(splitByEdit("ab!", 0, editOf("ab", "ab!", "ab!")!, false).pieces).toEqual([
      { text: "ab", kind: "plain" }, { text: "!", kind: "inserted" }]);
    expect(splitByEdit("ab", 0, editOf("ab!", "ab", "ab")!, false).pieces).toEqual([
      { text: "ab", kind: "plain" }, { text: "!", kind: "removed" }]);
    expect(editOf("a", "b", "other")).toBeNull();
  });

  it("joins the keys typed one after another in the same paragraph into one edit", async () => {
    const { paragraphEdits, runEditOf } = await import("./replay-view");
    const key = (index: number, before: string, after: string, source = "editor") =>
      ({ entry: "change", index, kind: "edit", source, before, after, removed: "", inserted: "" }) as unknown as ParagraphHistoryEntry;
    const history = [key(1, "", "Old"), key(3, "Old", "Old w"), key(4, "Old w", "Old wo"), key(5, "Old wo", "Old wor")];
    // Change 2 stands between 1 and 3, so the run starts at 3 and the whole word is marked, not one letter.
    expect(runEditOf(history, 5, "Old wor")).toEqual({ start: 3, removed: "", inserted: " wor" });
    expect(runEditOf(history, 9, "Old wor")).toBeNull();
    // A key from another source ends the run.
    const pasted = [...history.slice(0, 3), key(5, "Old wo", "Old wor", "paste")];
    expect(runEditOf(pasted, 5, "Old wor")).toEqual({ start: 6, removed: "", inserted: "r" });
    const nodes = [{ id: "p1", type: "paragraph", children: [{ type: "text", text: "Old wor", marks: [] }] }] as never;
    expect([...paragraphEdits([{ id: "p1", history }, { id: "gone", history }], 5, nodes)]).toEqual([
      ["p1", { start: 3, removed: "", inserted: " wor" }]]);
  });
});

describe("annotations in both replay views", () => {
  const accepted = { suggestion: { beforeRevision: 7, authorRole: "teacher" as const } };
  const restored = { restore: { revision: 10, restoredFromRevision: 4 } };
  const typed = { entry: "change", source: "editor", kind: "insert", removed: "", inserted: "A", index: 1, before: "", after: "A" } as const;
  const approved = { ...typed, ...accepted, index: 2, before: "A", after: "AB", inserted: "B" };
  const following = { ...typed, index: 3, before: "AB", after: "ABC", inserted: "C" };

  it("uses the same explanation in the change detail, spoken description and paragraph history", () => {
    expect(annotationLabel()).toBeNull();
    expect(annotationLabel({ restore: { revision: 10, restoredFromRevision: 4, blockId: "odlomak" } })).toBe("Vraćen odlomak iz verzije 4");
    expect(changeSourceLabel(typed)).toBe(t.sources.editor);
    for (const [event, label] of [[accepted, "Prihvaćen prijedlog nastavnika"], [restored, "Vraćena verzija 4 kao verzija 10"]] as const) {
      const row = { ...typed, ...event };
      expect(changeSourceLabel(row)).toBe(label);
      expect(describeChange(1, row.kind, [], row)).toContain(label);
      expect(historyRows([row], 1)[0]).toMatchObject({ source: label });
      expect(findForbiddenTerms(label, "hr")).toEqual([]);
    }
  });

  it("starts a fresh run after a gap even for consecutive indices from the same source", () => {
    const history: ParagraphHistoryEntry[] = [
      change(1, "A"),
      { entry: "gap", gap: "resumed", beforeIndex: 2 },
      change(2, "XY", "editor", "X"),
      change(3, "XYZ", "editor", "XY"),
    ];
    expect(runEditOf(history, 2, "XY")).toEqual({ start: 1, removed: "", inserted: "Y" });
    expect(runEditOf(history, 3, "XYZ")).toEqual({ start: 1, removed: "", inserted: "YZ" });
  });

  it("does not highlight adjacent typing as a suggestion or a suggestion as typing", () => {
    const history = [typed, approved, following];
    expect(runEditOf(history, 2, "AB")).toMatchObject({ inserted: "B" });
    expect(runEditOf(history, 3, "ABC")).toMatchObject({ inserted: "C" });
  });

  it("retains both explanations when a restore and an accepted suggestion overlap", () => {
    const overlap = { ...typed, ...restored, ...accepted };
    const labels = ["Vraćena verzija 4 kao verzija 10", "Prihvaćen prijedlog nastavnika"];
    const label = labels.join("; ");
    expect(annotationLabel(overlap)).toBe(label);
    expect(changeSourceLabel(overlap)).toBe(label);
    expect(describeChange(1, overlap.kind, [], overlap)).toContain(label);
    expect(historyRows([overlap], 1)[0]).toMatchObject({ source: label });
    expect(findForbiddenTerms(label, "hr")).toEqual([]);
  });
});

describe("a moved block (ED-POB-82)", () => {
  const block = (id: string, text: string) => ({ type: "paragraph" as const, id, children: [{ type: "text" as const, text, marks: [] }] });
  const [a, b, c] = [block("a", "Prvi."), block("b", "Drugi."), block("c", "Treći.")];
  const nodes = (...list: ReturnType<typeof block>[]) => list as unknown as Parameters<typeof movedSpan>[0];

  it("says between which places the order changed and names no block", () => {
    expect(movedSpan(nodes(a!, b!, c!), nodes(c!, a!, b!))).toEqual({ from: 1, to: 3 });
    // Neighbours swapped: the first pushed down and the second pushed up leave the same text.
    expect(movedSpan(nodes(a!, b!, c!), nodes(b!, a!, c!))).toEqual({ from: 1, to: 2 });
    expect(describeMove(4, { from: 1, to: 2 })).toBe("Promjena 4: promijenjen redoslijed blokova od 1. do 2. mjesta.");
  });

  it("is silent when the change did anything else", () => {
    expect(movedSpan(nodes(a!, b!), nodes(a!, b!))).toBeNull();
    expect(movedSpan(nodes(a!, b!), nodes(b!))).toBeNull();
    expect(movedSpan(nodes(a!, b!), nodes(b!, block("a", "Prvi, dopunjen.")))).toBeNull();
    expect(movedSpan(nodes(a!, b!), nodes(b!, c!))).toBeNull();
  });

  it("is silent when a table changed along with the order", () => {
    // A table projects to an empty paragraph; only its rich block shows the cells.
    const table = (cell: string) => replayBlockWith(block("t", "") as unknown as Parameters<typeof replayBlockWith>[0], [],
      { type: "table", id: "t", rows: [[cell]] } as unknown as Parameters<typeof replayBlockWith>[2]);
    const text = nodes(a!)[0]!;
    expect(movedSpan([text, table("1")], [table("1"), text])).toEqual({ from: 1, to: 2 });
    expect(movedSpan([text, table("1")], [table("2"), text])).toBeNull();
  });
});
