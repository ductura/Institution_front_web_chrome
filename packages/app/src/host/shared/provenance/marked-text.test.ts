import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import MarkedText from "./MarkedText";
import { ProvenanceMapView } from "./ProvenanceMap";
import { excerpt, nextMark, nextMarkOfKind, originFacts, placeRanges, textBlocksOfDocument, type OriginRange } from "./marked-text";
import { DEFAULT_SWITCHES } from "./model";
import { provenanceText as p } from "./messages.hr";
import { markedTextMessages as t } from "./text-messages.hr";
import { markedTextReader, markKindOf, type TextState } from "./text-read";

// Invented work and text; no real person or text.
const ORIGIN = "https://ductura.example.invalid";
const DOCUMENT = "izmisljeni-rad-1";
const H = "00000000-0000-4000-8000-0000000000b1";
const P1 = "00000000-0000-4000-8000-0000000000b2";
const P2 = "00000000-0000-4000-8000-0000000000b3";
const DOC = {
  schemaVersion: 3,
  nodes: [
    { type: "heading", id: H, level: 1, children: [{ type: "text", text: "Uvod", marks: [] }] },
    { type: "paragraph", id: P1, children: [
      { type: "text", text: "Prva rečenica. ", marks: [] },
      { type: "citation", sourceId: "00000000-0000-4000-8000-0000000000f1" },
      { type: "text", text: "Druga rečenica čćž.", marks: [] },
    ] },
    { type: "box", id: "kutija", children: [{ type: "paragraph", id: P2, children: [{ type: "text", text: "U kutiji 🙂 tekst.", marks: [] }] }] },
  ],
};
const range = (blockId: string, start: number, end: number, kind: OriginRange["kind"], segmentRef: string | null = null): OriginRange =>
  ({ blockId, start, end, kind, segmentRef });
const RANGES = [
  range(P1, 0, 15, "typed"),
  range(P1, 15, 34, "pasted_unknown"),
  range(P2, 9, 10, "assistant_inserted", "odsjecak-1"),
];

describe("PG-2 marked text: model", () => {
  it("reads the text blocks as the server counts them: text children only, a box walked in place", () => {
    expect(textBlocksOfDocument(DOC)).toEqual([
      { id: H, heading: true, level: 1, text: "Uvod" },
      { id: P1, heading: false, text: "Prva rečenica. Druga rečenica čćž." },
      { id: P2, heading: false, text: "U kutiji 🙂 tekst." },
    ]);
    expect(textBlocksOfDocument({ nodes: "nije popis" })).toBeNull();
    expect(textBlocksOfDocument(null)).toBeNull();
  });

  it("splits a block at the ranges in code points and numbers the marks in reading order, typed text unnumbered", () => {
    const text = placeRanges(4, textBlocksOfDocument(DOC) ?? [], RANGES);
    expect(text.blocks[1]).toEqual({ id: P1, heading: false, typed: false, runs: [
      { kind: "typed", text: "Prva rečenica. ", mark: null },
      { kind: "pasted_unknown", text: "Druga rečenica čćž.", mark: 1 },
    ] });
    // The emoji is one code point (two UTF-16 units): the range 9..10 is exactly it.
    expect(text.blocks[2]?.runs).toEqual([
      { kind: null, text: "U kutiji " }, { kind: "assistant_inserted", text: "🙂", mark: 2 }, { kind: null, text: " tekst." },
    ]);
    expect(text.marks.map((m) => [m.mark, m.kind, m.block])).toEqual([[1, "pasted_unknown", 2], [2, "assistant_inserted", 3]]);
    expect(text.skipped).toBe(0);
  });

  it("ORIG-VRSTA-WEB: a pasted_unknown range with unknownInput is marked apart as unknown_input, in words", () => {
    const wire = { blockId: P1, start: 15, end: 34, kind: "pasted_unknown" as const, segmentRef: null, unknownInput: true };
    expect(markKindOf(wire).kind).toBe("unknown_input");
    expect(markKindOf({ ...wire, unknownInput: false }).kind).toBe("pasted_unknown");
    const text = placeRanges(4, textBlocksOfDocument(DOC) ?? [], [range(P1, 0, 15, "typed"), markKindOf(wire)]);
    expect(text.marks.map((m) => [m.mark, m.kind])).toEqual([[1, "unknown_input"]]);
    expect(text.skipped).toBe(0);
    expect(t.markLabel("unknown_input", 1)).toBe("uneseno bez tipkanja, izvor nije opažen, oznaka 1");
    expect(originFacts(text).map((f) => f.kind)).toContain("unknown_input");
  });

  it("calls a block typed only when typed ranges cover all of it", () => {
    const blocks = textBlocksOfDocument(DOC) ?? [];
    const whole = placeRanges(4, blocks, [range(H, 0, 2, "typed"), range(H, 2, 4, "typed"), range(P1, 0, 15, "typed")]);
    expect(whole.blocks.map((b) => b.typed)).toEqual([true, false, false]);
  });

  it("leaves out and counts a range of an unknown block, past the end, empty or overlapping; never guesses", () => {
    const text = placeRanges(4, textBlocksOfDocument(DOC) ?? [], [
      range("00000000-0000-4000-8000-00000000dead", 0, 2, "pasted_unknown"),
      range(H, 0, 5, "pasted_unknown"),
      range(P1, 0, 10, "imported_file"),
      range(P1, 5, 12, "pasted_known"),
      range(P2, 3, 3, "imported_file"),
    ]);
    expect(text.skipped).toBe(4);
    expect(text.marks.map((m) => m.kind)).toEqual(["imported_file"]);
    expect(text.blocks[0]?.runs).toEqual([{ kind: null, text: "Uvod" }]);
  });

  // NF-NAS-1: counts of the record per kind, in code points, in the fixed order of the list; text no range covers
  // is its own row. No share, no total, no ordering by size.
  it("counts the recorded ranges and their characters per kind, uncovered text apart, skipped ranges left out", () => {
    expect(originFacts(placeRanges(4, textBlocksOfDocument(DOC) ?? [], RANGES))).toEqual([
      { kind: "assistant_inserted", ranges: 1, characters: 1 },
      { kind: "pasted_unknown", ranges: 1, characters: 19 },
      { kind: null, ranges: null, characters: 20 },
    ]);
    const skipped = placeRanges(4, [{ id: "t", heading: false, text: "abc" }], [range("t", 0, 9, "pasted_known"), range("x", 0, 1, "imported_file")]);
    expect(originFacts(skipped)).toEqual([{ kind: null, ranges: null, characters: 3 }]);
    // D-127: typed text is never counted, so an all-typed text has no row at all.
    expect(originFacts(placeRanges(4, [{ id: "t", heading: false, text: "Sve tipkano." }], [range("t", 0, 12, "typed")]))).toEqual([]);
    expect(originFacts(placeRanges(4, [{ id: "t", heading: false, text: "" }], []))).toEqual([]);
  });

  it("steps to the next mark and back to the first after the last", () => {
    expect([nextMark(0, 3), nextMark(1, 3), nextMark(3, 3), nextMark(0, 0)]).toEqual([1, 2, 1, 0]);
  });

  it("NF-NAS-6: steps to the next mark of one kind, round again, 0 when the text has none of it", () => {
    const marks = [
      { mark: 1, kind: "pasted_unknown", text: "a", block: 1 },
      { mark: 2, kind: "imported_file", text: "b", block: 1 },
      { mark: 3, kind: "pasted_unknown", text: "c", block: 2 },
    ] as const;
    expect(nextMarkOfKind(marks, 0, "pasted_unknown")).toBe(1);
    expect(nextMarkOfKind(marks, 1, "pasted_unknown")).toBe(3);
    expect(nextMarkOfKind(marks, 3, "pasted_unknown")).toBe(1);
    expect(nextMarkOfKind(marks, 1, "imported_file")).toBe(2);
    expect(nextMarkOfKind(marks, 2, "imported_file")).toBe(2);
    expect(nextMarkOfKind(marks, 0, "assistant_match")).toBe(0);
  });

  it("shortens a long segment at a word for the list", () => {
    expect(excerpt("kratko")).toBe("kratko");
    expect(excerpt(`${"riječ ".repeat(30)}kraj`, 20)).toBe("riječ riječ riječ…");
  });
});

function reader(answers: Record<string, Response | Error>) {
  const transport = vi.fn<typeof fetch>(async (url) => {
    const path = new URL(String(url)).pathname;
    const answer = answers[path];
    if (answer === undefined) throw new Error(`unexpected ${path}`);
    if (answer instanceof Error) throw answer;
    return answer.clone();
  });
  return { transport, read: markedTextReader({ baseUrl: ORIGIN, fetchImpl: transport }) };
}
const SEGMENTS = `/api/v1/works/${DOCUMENT}/origin-segments`;
const VERSION = `/api/v1/works/${DOCUMENT}/versions/4`;
const json = (status: number, code: string) => Response.json({ code }, { status });

describe("PG-2 marked text: read", () => {
  it("reads the ranges, then the text of exactly their revision", async () => {
    const { transport, read } = reader({
      [SEGMENTS]: Response.json({ revision: 4, segments: RANGES }),
      [VERSION]: Response.json({ revision: 4, document: JSON.stringify(DOC) }),
    });
    const got = await read(DOCUMENT);
    expect(got.kind).toBe("text");
    if (got.kind === "text") expect([got.text.revision, got.text.marks.length]).toEqual([4, 2]);
    expect(transport.mock.calls.map(([url, init]) => [new URL(String(url)).pathname, init?.method])).toEqual([[SEGMENTS, "GET"], [VERSION, "GET"]]);
  });

  it("ED-POB-37: a range of a note marks no word of its paragraph and is not counted as one that does not fit", async () => {
    const noted = [...RANGES, { ...range(P1, 0, 15, "pasted_unknown"), note: 0 }, { ...range(P2, 0, 5, "pasted_unknown"), unknownInput: true, note: 0 }];
    const read = async (segments: readonly object[]) => reader({
      [SEGMENTS]: Response.json({ revision: 4, segments }),
      [VERSION]: Response.json({ revision: 4, document: JSON.stringify(DOC) }),
    }).read(DOCUMENT);
    const got = await read(noted);
    expect(got).toEqual({ kind: "text", text: placeRanges(4, textBlocksOfDocument(DOC) ?? [], RANGES) });
    expect(got.kind === "text" && got.text.skipped).toBe(0);
    // With no range of the text itself nothing of it is marked, also not as typed.
    expect(await read(noted.slice(RANGES.length))).toEqual({ kind: "noRanges" });
  });

  it("says no ranges were recorded instead of drawing text without marks", async () => {
    expect(await reader({ [SEGMENTS]: Response.json({ revision: null, segments: [] }) }).read(DOCUMENT)).toEqual({ kind: "noRanges" });
    expect(await reader({ [SEGMENTS]: Response.json({ revision: 3, segments: [] }) }).read(DOCUMENT)).toEqual({ kind: "noRanges" });
  });

  it("maps 401, 404 (someone else's work), 503, a broken answer, another revision and a network failure", async () => {
    expect(await reader({ [SEGMENTS]: json(401, "unauthorized") }).read(DOCUMENT)).toEqual({ kind: "signedOut" });
    expect(await reader({ [SEGMENTS]: json(404, "not_found") }).read(DOCUMENT)).toEqual({ kind: "notFound" });
    expect(await reader({ [SEGMENTS]: json(503, "unavailable") }).read(DOCUMENT)).toEqual({ kind: "unavailable" });
    expect(await reader({ [SEGMENTS]: Response.json({ revision: 4, segments: [{ blockId: P1 }] }) }).read(DOCUMENT)).toEqual({ kind: "unavailable" });
    const ok = Response.json({ revision: 4, segments: RANGES });
    expect(await reader({ [SEGMENTS]: ok, [VERSION]: json(404, "not_found"), [`/api/v1/teacher/works/${DOCUMENT}/submission-versions/4`]: json(401, "unauthorized") }).read(DOCUMENT)).toEqual({ kind: "signedOut" });
    expect(await reader({ [SEGMENTS]: ok, [VERSION]: Response.json({ revision: 5, document: JSON.stringify(DOC) }) }).read(DOCUMENT)).toEqual({ kind: "unavailable" });
    expect(await reader({ [SEGMENTS]: ok, [VERSION]: Response.json({ revision: 4, document: "{" }) }).read(DOCUMENT)).toEqual({ kind: "unavailable" });
    expect(await reader({ [SEGMENTS]: new Error("offline") }).read(DOCUMENT)).toEqual({ kind: "unavailable" });
    expect(await reader({}).read("")).toEqual({ kind: "notFound" });
  });
});

const SUBMITTED = `/api/v1/teacher/works/${DOCUMENT}/submission-versions/4`;

describe("PODRIJETLO-TEKST-KOLEGIJ: a course teacher reads the submitted revision", () => {
  const ok = () => Response.json({ revision: 4, segments: RANGES });

  it("places the marks on the submitted text when the submitted revision is the revision of the ranges", async () => {
    const { transport, read } = reader({
      [SEGMENTS]: ok(),
      [VERSION]: json(404, "not_found"),
      [SUBMITTED]: Response.json({ revision: 4, current: true, round: 1, document: JSON.stringify(DOC) }),
    });
    const got = await read(DOCUMENT);
    expect(got.kind).toBe("text");
    if (got.kind === "text") expect([got.text.revision, got.text.marks.length]).toEqual([4, 2]);
    expect(transport.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual([SEGMENTS, VERSION, SUBMITTED]);
  });

  it("places the marks on an earlier submission when the ranges are of that revision", async () => {
    const got = await reader({
      [SEGMENTS]: ok(),
      [VERSION]: json(404, "not_found"),
      [SUBMITTED]: Response.json({ revision: 4, current: false, round: 1, document: JSON.stringify(DOC) }),
    }).read(DOCUMENT);
    expect(got.kind).toBe("text");
    if (got.kind === "text") expect(got.text.revision).toBe(4);
  });

  it("draws no marks when the submitted revision is not the revision of the ranges", async () => {
    // The route answers 404 for a revision that was not submitted (the ranges are on a later draft).
    expect(await reader({ [SEGMENTS]: ok(), [VERSION]: json(404, "not_found"), [SUBMITTED]: json(404, "not_found") }).read(DOCUMENT)).toEqual({ kind: "notSubmitted" });
    // A body for another revision is never drawn with these ranges.
    expect(await reader({ [SEGMENTS]: ok(), [VERSION]: json(404, "not_found"), [SUBMITTED]: Response.json({ revision: 3, current: true, round: 1, document: JSON.stringify(DOC) }) }).read(DOCUMENT)).toEqual({ kind: "notSubmitted" });
  });

  it("maps the teacher route's other failures, and does not ask it when the owner route already answered", async () => {
    const miss = json(404, "not_found");
    expect(await reader({ [SEGMENTS]: ok(), [VERSION]: miss, [SUBMITTED]: json(401, "unauthorized") }).read(DOCUMENT)).toEqual({ kind: "signedOut" });
    expect(await reader({ [SEGMENTS]: ok(), [VERSION]: json(404, "not_found"), [SUBMITTED]: json(503, "unavailable") }).read(DOCUMENT)).toEqual({ kind: "unavailable" });
    expect(await reader({ [SEGMENTS]: ok(), [VERSION]: json(404, "not_found"), [SUBMITTED]: Response.json({ revision: 4, current: true, round: 1, document: "{" }) }).read(DOCUMENT)).toEqual({ kind: "unavailable" });
    expect(await reader({ [SEGMENTS]: ok(), [VERSION]: json(404, "not_found"), [SUBMITTED]: new Error("offline") }).read(DOCUMENT)).toEqual({ kind: "unavailable" });
    // The teacher route is asked only after a 404: on a 503 of the owner route it is never called.
    const owner503 = reader({ [SEGMENTS]: ok(), [VERSION]: json(503, "unavailable"), [SUBMITTED]: Response.json({ revision: 4, current: true, round: 1, document: JSON.stringify(DOC) }) });
    expect(await owner503.read(DOCUMENT)).toEqual({ kind: "unavailable" });
    expect(owner503.transport.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual([SEGMENTS, VERSION]);
  });
});

const READY: TextState = { kind: "text", text: placeRanges(4, textBlocksOfDocument(DOC) ?? [], RANGES) };
const view = (state: TextState, origin = true, typed = false) =>
  renderToStaticMarkup(createElement(MarkedText, { state, origin, typed, onRetry: () => {} }));

describe("PG-2 marked text: view", () => {
  it("names every mark in words next to its line, with who typed and „nije dokaz autorstva” under it", () => {
    const out = view(READY);
    expect(out).toContain(t.markLabel("pasted_unknown", 1));
    expect(out).toContain(t.markLabel("assistant_inserted", 2));
    expect(out).toContain('data-kind="pasted_unknown"');
    for (const text of [t.heading, t.revision(4), t.next, t.whoTyped, t.notProof, t.tableCaption]) expect(out).toContain(text);
    expect(out).toContain("<table");
    expect(out).not.toMatch(/ritam|ms\b|%/i);
    expect(out).not.toContain(t.kind("typed"));
  });

  it("lists per kind how the text came in as counts and lengths, in words, without a share or a total", () => {
    const facts = (out: string) => out.match(/<section data-origin-facts[^>]*>.*?<\/section>/)?.[0] ?? "";
    const shown = facts(view(READY));
    for (const text of [t.factsHeading, t.factsCaption, t.colWay, t.colRanges, t.colCharacters, t.factKind("pasted_unknown"), t.factKind(null)]) expect(shown).toContain(text);
    expect(shown).toMatch(/<th[^>]*role="rowheader"[^>]*>zalijepljeno, izvor nije opažen<\/th><td[^>]*data-numeric="true"[^>]*>1<\/td><td[^>]*data-numeric="true"[^>]*>19<\/td>/);
    expect(shown).toMatch(/bez zapisa o načinu unosa<\/th><td[^>]*>—<\/td><td[^>]*>20<\/td>/);
    // D-127: no typed row and no count of typed text, whatever the switches.
    for (const [origin, typed] of [[true, false], [true, true], [false, false], [false, true]] as const) {
      expect(facts(view(READY, origin, typed))).not.toContain(t.factKind("typed"));
    }
    expect(shown).not.toMatch(/%|udio\b|ukupno|vjerojatn|autor/i);
  });

  // NF-NAS-6 (D-316): the sentence with the numbers stands above the text, the NF-NAS-1 table below it.
  it("says per recorded kind the segments and characters above the text, with a button to its segments", () => {
    const out = view(READY);
    const sentence = out.match(/<div data-fact-sentence[^>]*>.*?<\/ul><\/div>/)?.[0] ?? "";
    expect(sentence).toContain(t.sentence("pasted_unknown", 1, 19));
    expect(sentence).toContain(t.sentence("assistant_inserted", 1, 1));
    expect(t.sentence("pasted_unknown", 1, 19)).toBe("Zalijepljeno, izvor nije opažen: 1 odsječak, 19 znakova.");
    expect(t.sentence("imported_file", 3, 2)).toBe("Uvezeno iz datoteke: 3 odsječka, 2 znaka.");
    expect(sentence).toContain('data-show-kind="pasted_unknown"');
    expect(sentence).toContain(t.showSegments("assistant_inserted"));
    // D-127 and D-316: no typed line, no line for text without a record, no share and no total.
    expect(sentence).not.toContain(t.kind("typed"));
    expect(sentence).not.toContain(t.factKind(null));
    expect(sentence).not.toMatch(/%|udio\b|ukupno|vjerojatn|autor/i);
    const at = (marker: string) => out.indexOf(marker);
    expect(at("data-fact-sentence")).toBeLessThan(at("data-map-text"));
    expect(at("data-map-text")).toBeLessThan(at("data-origin-facts"));
    // Origin off turns the buttons off with the step; an all-typed text has no sentence.
    expect(view(READY, false).match(/<button[^>]*data-show-kind="pasted_unknown"[^>]*>/)?.[0]).toContain("disabled");
    const allTyped: TextState = { kind: "text", text: placeRanges(4, [{ id: "t", heading: false, text: "Sve tipkano." }], [range("t", 0, 12, "typed")]) };
    expect(view(allTyped, true, true)).not.toContain("data-fact-sentence");
  });

  it("says neutrally that no paste, import or assistant transfer is recorded when the table has no rows", () => {
    const allTyped: TextState = { kind: "text", text: placeRanges(4, [{ id: "t", heading: false, text: "Sve tipkano." }], [range("t", 0, 12, "typed")]) };
    for (const typed of [false, true]) {
      const shown = view(allTyped, true, typed).match(/<section data-origin-facts[^>]*>.*?<\/section>/)?.[0] ?? "";
      expect(shown).toContain(t.factsEmpty);
      expect(shown).not.toContain(t.factKind("typed"));
    }
    // D-127: the empty text claims nothing about the whole text and nothing about writing in Ductura.
    expect(t.factsEmpty).not.toMatch(/nema zabilježenih odsječaka|Ducturi|osim/);
  });

  it("labels typed text only while „Upisano u Ducturi” is on; origin off turns the sheet and the step off", () => {
    expect(view(READY, true, true)).toContain(t.kind("typed"));
    expect(view(READY, true, false)).not.toContain(t.kind("typed"));
    const off = view(READY, false, false);
    expect(off).toContain('data-origin="off"');
    expect(off.match(/<button[^>]*data-next-mark[^>]*>/)?.[0]).toContain("disabled");
  });

  // A paragraph of a typed and a pasted range: the typed words follow the typed range only, the paragraph carries no
  // typed line, and the pasted range keeps its own words (the display never claims more than the record).
  it("marks only the typed range of a mixed paragraph as typed, never the whole paragraph", () => {
    const out = view(READY, true, true);
    const paragraph = out.match(new RegExp(`<p data-block="${P1}"[^>]*>.*?</p>`))?.[0] ?? "";
    expect(paragraph).not.toMatch(/class="[^"]*pvTyped/);
    expect(paragraph).toMatch(/<span data-kind="typed">Prva rečenica\. <\/span><span[^>]*data-typed-label[^>]*>upisano u Ducturi<\/span>/);
    expect(paragraph.match(/data-typed-label/g)).toHaveLength(1);
    expect(paragraph).toMatch(/data-kind="pasted_unknown"[^>]*>Druga rečenica čćž\.<\/span><span[^>]*>zalijepljeno, izvor nije opažen, oznaka 1</);
    const whole = renderToStaticMarkup(createElement(MarkedText, { state: { kind: "text", text: placeRanges(4, [{ id: "t", heading: false, text: "Sve tipkano." }], [range("t", 0, 12, "typed")]) },
      origin: true, typed: true, onRetry: () => {} }));
    expect(whole).toMatch(/<p data-block="t" class="[^"]*pvTyped[^"]*">Sve tipkano\.<span[^>]*data-typed-label/);
  });

  it("shows loading, an error with retry, no ranges, not found and signed out", () => {
    expect(view({ kind: "loading" })).toContain(t.loading);
    expect(view({ kind: "unavailable" })).toContain(t.retry);
    expect(view({ kind: "noRanges" })).toContain("još nije dostupan");
    expect(view({ kind: "notSubmitted" })).toContain(p.textNotSubmitted);
    expect(view({ kind: "notSubmitted" })).not.toContain("još nije dostupan");
    expect(view({ kind: "notFound" })).toContain("Rad nije pronađen.");
    expect(view({ kind: "signedOut" })).toContain("Sesija je istekla.");
    for (const kind of ["loading", "noRanges", "notSubmitted", "notFound", "signedOut", "unavailable"] as const) expect(view({ kind })).not.toContain("<table");
  });

  it("is drawn in the map only when the work has marks", () => {
    const map = (kind: "marked" | "noMarks") => renderToStaticMarkup(createElement(ProvenanceMapView, {
      state: { kind }, switches: DEFAULT_SWITCHES, onSwitches: () => {}, onRetry: () => {}, text: READY,
    }));
    expect(map("marked")).toContain(t.heading);
    expect(map("noMarks")).not.toContain(t.heading);
  });
});
