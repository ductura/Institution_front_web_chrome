// NTE-RS-1: the five indicators of "Sažetak rada na jednoj stranici". Invented text, sources and dates only.
import { describe, expect, it } from "vitest";

import type { LiveTextDocument } from "../../../../../../src/components/teacher/comment-place";
import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import { runCore } from "../../editor/lekta-core/report";
import { coreDocOfLive, digestOf, digestText, INDICATORS, lektaOf, sourcesOf, type DigestInput } from "./model";
import { workDigestMessages as t } from "./messages.hr";

const SRC = { id: "11111111-1111-4111-8111-111111111111", type: "book", authors: [{ kind: "person", family: "Autor A", given: "Ana" }], year: 2019, title: "Ogledna knjiga", place: "Grad", publisher: "Nakladnik" };
const SRC2 = { ...SRC, id: "11111111-1111-4111-8111-111111111112", title: "Druga ogledna knjiga" };
const MISSING = "33333333-3333-4333-8333-333333333333";
const text = (value: string) => ({ type: "text", text: value, marks: [] });
const cite = (sourceId: string) => ({ type: "citation", sourceId });
let n = 0;
const id = () => `22222222-2222-4222-8222-${String(++n).padStart(12, "0")}`;
const heading = (value: string, level = 1) => ({ type: "heading", id: id(), level, children: [text(value)] });
const para = (...children: unknown[]) => ({ type: "paragraph", id: id(), children });

/** 1. Uvod (6 words, two citations of one source, one citation of a source not on the list) and the list of sources. */
const DOC = {
  schemaVersion: 3,
  sources: [SRC, SRC2],
  nodes: [
    heading("1. Uvod"),
    para(text("Ovo je ogledna rečenica rada "), cite(SRC.id), text(" ovdje."), cite(SRC.id), cite(MISSING)),
    heading("Literatura"),
    para(text("Autor A. 2019. Ogledna knjiga. Grad: Nakladnik.")),
  ],
} as unknown as LiveTextDocument;

const SUMMARY = {
  summaryFormat: "ductus-process-summary-v1",
  sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 2, items: [
    { from: "2026-11-02T09:00:00.000Z", to: "2026-11-02T10:00:00.000Z" },
    { from: "2026-11-03T15:00:00.000Z", to: "2026-11-03T15:40:00.000Z" },
  ] },
  pastes: { evidenceKind: "observed", listedAboveCharacters: 200, listed: [], smallerCount: 0 },
  gaps: { evidenceKind: "observed", items: [] },
  recordState: "complete",
} as unknown as ProcessSummaryV1;

const RECEIPT = { submittedAt: "2026-11-04T08:05:00.000Z", dueAt: "2026-11-05T22:59:00.000Z", afterDeadline: false, version: 7, record: "continuous" as const };
const input = (over: Partial<DigestInput> = {}): DigestInput => ({
  document: DOC, summary: SUMMARY, details: { activeEditingMinutes: 100, keyEvents: [] }, range: { wordMin: 1000, wordMax: 1500 }, receipt: RECEIPT, ...over,
});
const row = (rows: ReturnType<typeof digestOf>, which: string) => rows.find((r) => r.id === which)!;

describe("work digest model (NTE-RS-1)", () => {
  it("gives the five indicators in a fixed order, each with an explanation", () => {
    const rows = digestOf(input());
    expect(rows.map((r) => r.id)).toEqual([...INDICATORS]);
    for (const r of rows) expect(r.explain.length).toBeGreaterThan(40);
  });

  it("counts the body words as Lekta does, excluding the bibliography section", () => {
    const rows = digestOf(input());
    expect(row(rows, "words").value).toBe("6 riječi");
    expect(row(rows, "words").detail).toBe("Zadatak traži 1.000 do 1.500 riječi.");
  });

  it("says when the assignment asks no range, and when the range was not read, instead of guessing", () => {
    expect(row(digestOf(input({ range: { wordMin: null, wordMax: null } })), "words").detail).toBe(t.words.rangeNone);
    expect(row(digestOf(input({ range: { wordMin: 800, wordMax: null } })), "words").detail).toBe("Zadatak traži najmanje 800 riječi.");
    expect(row(digestOf(input({ range: null })), "words").detail).toBe(t.words.rangeUnknown);
  });

  it("gives the active editing time with the sessions and their span; no details means unavailable, never zero", () => {
    const rows = digestOf(input());
    expect(row(rows, "time").value).toBe("1 h 40 min");
    expect(row(rows, "time").detail).toBe("2 sesije, od 2. 11. 2026. u 10:00 do 3. 11. 2026. u 16:40.");
    expect(row(digestOf(input({ details: null })), "time").value).toBeNull();
  });

  it("counts citations, distinct listed sources and citations naming no listed source", () => {
    expect(sourcesOf(DOC)).toEqual({ citations: 3, cited: 1, listed: 2, open: 1 });
    const sources = row(digestOf(input()), "sources");
    expect(sources.value).toBe("1 citiran izvor");
    expect(sources.detail).toBe("3 navoda u tekstu, 2 izvora na popisu rada, 1 navod bez izvora s popisa.");
  });

  it("counts the citations inside a formatted footnote (ED-POB-38)", () => {
    const note = { type: "footnote", text: "Vidi", content: [text("Vidi "), cite(SRC.id), cite(MISSING)] };
    const doc = { schemaVersion: 4, sources: [SRC], nodes: [para(text("Tvrdnja"), note, { type: "footnote", text: "Obična." })] } as unknown as LiveTextDocument;
    expect(sourcesOf(doc)).toEqual({ citations: 2, cited: 1, listed: 1, open: 1 });
  });

  it("reads a v1 text (no sources) as no citation, not as unavailable", () => {
    const v1 = { schemaVersion: 1, nodes: [para(text("Kratki ogledni tekst."))] } as unknown as LiveTextDocument;
    expect(sourcesOf(v1)).toEqual({ citations: 0, cited: 0, listed: 0, open: 0 });
    expect(row(digestOf(input({ document: v1 })), "sources").value).toBe("0 citiranih izvora");
  });

  it("runs the lekta-core report on the live text; the range adds the scope check", () => {
    const withRange = lektaOf(DOC, { wordMin: 1000, wordMax: 1500 });
    const without = lektaOf(DOC, null);
    expect(withRange.deviations).toBe(runCore(coreDocOfLive(DOC), { wordMin: 1000, wordMax: 1500, requiredSections: [] }).deviations);
    expect(withRange.findings.some((f) => f.id === "scope-short")).toBe(true);
    expect(withRange.deviations).toBe(without.deviations + 1);
    expect(row(digestOf(input()), "lekta").value).toBe(withRange.deviations === 0 ? "bez odstupanja" : t.lekta.value(withRange.deviations));
    expect(row(digestOf(input({ range: null })), "lekta").detail).toBe(t.lekta.noRange);
  });

  it("maps the live blocks to the core's kinds, with heading levels", () => {
    const core = coreDocOfLive(DOC);
    expect(core.blocks.map((b) => b.kind)).toEqual(["heading", "paragraph", "heading", "paragraph"]);
    expect(core.blocks[0]).toEqual({ index: 0, kind: "heading", text: "1. Uvod", level: 1 });
  });

  it("without the text, words, sources and Lekta are unavailable; time and record still come from the summary", () => {
    const rows = digestOf(input({ document: null }));
    expect(rows.filter((r) => r.value === null).map((r) => r.id)).toEqual(["words", "sources", "lekta"]);
    expect(row(rows, "record").value).toBe(t.record.complete);
  });

  it("states the record and the receipt's facts; no receipt and an unread receipt read apart", () => {
    expect(row(digestOf(input()), "record").detail).toBe("Potvrda predaje za verziju 7, predano 4. 11. 2026. u 9:05; zapis do predaje bez praznina.");
    expect(row(digestOf(input({ receipt: null })), "record").detail).toBe(t.record.noReceipt);
    expect(row(digestOf(input({ receipt: undefined })), "record").detail).toBe(t.record.receiptUnknown);
    const gaps = { ...SUMMARY, gaps: { evidenceKind: "observed", items: [
      { previousEndedAt: "2026-11-02T10:00:00.000Z", nextStartedAt: "2026-11-03T15:00:00.000Z" },
    ] }, recordState: "has_gaps" } as unknown as ProcessSummaryV1;
    expect(row(digestOf(input({ summary: gaps })), "record").value).toBe("Zapis ima 1 prazninu");
    expect(row(digestOf(input({ receipt: { ...RECEIPT, record: "with_gaps" } })), "record").detail).toContain("zapis do predaje s prazninama");
  });

  it("copies the same rows and explanations as on the screen", () => {
    const rows = digestOf(input({ details: null }));
    const copied = digestText(rows);
    for (const r of rows) {
      expect(copied).toContain(`${t.title[r.id]}: ${r.value ?? t.unavailable}`);
      expect(copied).toContain(r.explain);
    }
  });
});

it("EF-187: resumes counting after the bibliography when another heading starts a section", () => {
  const document = { schemaVersion: 3, sources: [], nodes: [
    heading("Uvod"), para(text("Jedna riječ.")), heading("Literatura"), para(text("Ogledni izvor.")),
    heading("Prilog"), para(text("Dodatak.")),
  ] } as unknown as LiveTextDocument;
  const words = row(digestOf(input({ document })), "words");
  expect(words.value).toBe("3 riječi");
  expect(words.explain).toContain("do sljedećeg naslova");
});
