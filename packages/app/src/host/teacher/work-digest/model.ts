// NTE-RS-1: "Sažetak rada na jednoj stranici". Five indicators of one work, each with what it is and what it is not:
// words, time, sources, Lekta, record. Pure: it reads what the page already holds (the verified live text, the process
// summary, the assignment's range, the signed receipt's facts) and computes nothing the server or Lekta does not.
//   words    the body of the text without the list of sources, counted as Lekta counts it (lekta-core `bodyWords`)
//   time     the active editing minutes and the sessions of the process summary
//   sources  the citations placed in the editor and the sources in the work's own list
//   Lekta    the lekta-core report (the same checks the student sees in the editor) on the text the teacher reads
//   record   the state of the record and the facts of the receipt; never "proof of authorship"
// A part that was not read is `null` and the page says "Trenutačno nije dostupno"; it is never shown as zero or "fine".
import type { LiveBlock, LiveTextDocument } from "../../../../../../src/components/teacher/comment-place";
import { blockText, commentBlocks } from "../../../../../../src/components/teacher/comment-place";
import { runCore } from "../../editor/lekta-core/report";
import { cellCitationsOf } from "../../../../../editor-core/src/document/document/schema.ts";
import { withFootnoteContent } from "../../../../../editor-core/src/document/citation/footnote-words.ts";
import { bodyWords } from "../../../../../lekta/ductura/jezgra.mjs";
import type { CoreBlock, CoreBlockKind, CoreDoc, CoreReport } from "../../editor/lekta-core/types";
import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import { gapCount } from "../../../../../../src/components/summary/steps-not-received";
import { duration, period, sessionsCount, at, type SummaryDetails } from "../n10/model";
import type { Facts } from "../n06/model";
import { workDigestMessages as t } from "./messages.hr";

export type IndicatorId = "words" | "time" | "sources" | "lekta" | "record";
export const INDICATORS: readonly IndicatorId[] = ["words", "time", "sources", "lekta", "record"];

/** One row of the page: the value, one line of detail and the explanation. `value` null: the part was not read. */
export type Indicator = { readonly id: IndicatorId; readonly value: string | null; readonly detail: string | null; readonly explain: string };

export type WordRange = { readonly wordMin: number | null; readonly wordMax: number | null };

/** What the page holds. Each part is null when its read failed; `range` null also when the assignment was not read. */
export type DigestInput = {
  readonly document: LiveTextDocument | null;
  readonly summary: ProcessSummaryV1;
  readonly details: SummaryDetails | null;
  readonly range: WordRange | null;
  readonly receipt: Facts["receipt"] | undefined;
};

const KIND: Readonly<Record<string, CoreBlockKind>> = {
  heading: "heading", paragraph: "paragraph", quote: "quote", bulletItem: "list", orderedItem: "list", codeBlock: "paragraph",
};

/** The text blocks of the live document as lekta-core reads them (the same model `coreDocOf` builds from the editor). */
export function coreDocOfLive(doc: LiveTextDocument): CoreDoc {
  const blocks: CoreBlock[] = [];
  commentBlocks(doc).forEach((node: LiveBlock, index) => {
    const kind = KIND[node.type];
    if (kind === undefined) return;
    const text = blockText(node).replace(/\s+/g, " ").trim();
    if (kind !== "heading") { blocks.push({ index, kind, text }); return; }
    const level = "level" in node ? Math.max(1, Math.min(9, Number(node.level) || 1)) : 1;
    blocks.push({ index, kind, text, level });
  });
  return { blocks };
}

export type SourceCount = { readonly citations: number; readonly cited: number; readonly listed: number; readonly open: number };

/** Citations placed in the editor, the distinct sources they name, the work's list, and citations naming no listed source. */
export function sourcesOf(doc: LiveTextDocument): SourceCount {
  const listed = new Set<string>("sources" in doc ? doc.sources.map((s) => s.id) : []);
  const cited = new Set<string>();
  let citations = 0, open = 0;
  // R-79: the cells of a table name their sources beside the text blocks.
  const cells = doc.nodes.map((node) => ({ children: cellCitationsOf(node) }));
  for (const node of [...commentBlocks(doc), ...cells]) {
    for (const child of withFootnoteContent<{ readonly type: string }>(node.children)) {
      if (child.type !== "citation" || !("sourceId" in child)) continue;
      citations += 1;
      if (listed.has(String(child.sourceId))) cited.add(String(child.sourceId));
      else open += 1;
    }
  }
  return { citations, cited: cited.size, listed: listed.size, open };
}

/** lekta-core on the live text. Required sections are not given to the teacher, so they are not checked (said on the page). */
export function lektaOf(doc: LiveTextDocument, range: WordRange | null): CoreReport {
  return runCore(coreDocOfLive(doc), { wordMin: range?.wordMin ?? null, wordMax: range?.wordMax ?? null, requiredSections: [] });
}

const nf = new Intl.NumberFormat("hr-HR");
const num = (n: number): string => nf.format(n);

function wordsRow(doc: LiveTextDocument | null, range: WordRange | null): Indicator {
  const words = doc === null ? null : bodyWords(coreDocOfLive(doc));
  const value = words === null ? null : t.words.value(words, num(words));
  const asked = range === null ? t.words.rangeUnknown
    : range.wordMin === null && range.wordMax === null ? t.words.rangeNone
    : t.words.range(range.wordMin === null ? null : num(range.wordMin), range.wordMax === null ? null : num(range.wordMax));
  return { id: "words", value, detail: asked, explain: t.words.explain };
}

function timeRow(summary: ProcessSummaryV1, details: SummaryDetails | null): Indicator {
  const span = period(summary.sessions.items);
  const sessions = sessionsCount(summary.sessions.count);
  return {
    id: "time",
    value: details === null ? null : duration(details.activeEditingMinutes),
    detail: span === null ? sessions : t.time.detail(sessions, at(span.from), at(span.to)),
    explain: t.time.explain,
  };
}

function sourcesRow(doc: LiveTextDocument | null): Indicator {
  if (doc === null) return { id: "sources", value: null, detail: null, explain: t.sources.explain };
  const s = sourcesOf(doc);
  return { id: "sources", value: t.sources.value(s.cited), detail: t.sources.detail(s.citations, s.listed, s.open), explain: t.sources.explain };
}

function lektaRow(doc: LiveTextDocument | null, range: WordRange | null): Indicator {
  if (doc === null) return { id: "lekta", value: null, detail: null, explain: t.lekta.explain };
  const report = lektaOf(doc, range);
  return { id: "lekta", value: t.lekta.value(report.deviations), detail: range === null ? t.lekta.noRange : t.lekta.checked, explain: t.lekta.explain };
}

function recordRow(summary: ProcessSummaryV1, receipt: Facts["receipt"] | undefined): Indicator {
  const gaps = gapCount(summary);
  const value = gaps === 0 ? t.record.complete : t.record.gaps(gaps);
  const detail = receipt === undefined ? t.record.receiptUnknown
    : receipt === null ? t.record.noReceipt
    : t.record.receipt(receipt.version, at(receipt.submittedAt), receipt.record === "continuous");
  return { id: "record", value, detail, explain: t.record.explain };
}

/** The five rows, always in the same order, never ranked or scored. */
export function digestOf(input: DigestInput): readonly Indicator[] {
  const { document, summary, details, range, receipt } = input;
  return [wordsRow(document, range), timeRow(summary, details), sourcesRow(document), lektaRow(document, range), recordRow(summary, receipt)];
}

/** What the small pictures are drawn from; a part that was not read is null and has no picture. */
export type Glance = {
  readonly words: { readonly count: number; readonly min: number | null; readonly max: number | null } | null;
  /** The length of each session in minutes, in order. */
  readonly sessions: readonly number[];
  readonly sources: SourceCount | null;
  readonly deviations: number | null;
  readonly gaps: number;
};

export function glanceOf({ document, summary, range }: DigestInput): Glance {
  return {
    words: document === null ? null : { count: bodyWords(coreDocOfLive(document)), min: range?.wordMin ?? null, max: range?.wordMax ?? null },
    sessions: summary.sessions.items.map((s) => Math.max(1, Math.round((Date.parse(s.to) - Date.parse(s.from)) / 60_000))),
    sources: document === null ? null : sourcesOf(document),
    deviations: document === null ? null : lektaOf(document, range).deviations,
    gaps: gapCount(summary),
  };
}

/** The plain text of the page, for "Stavi sažetak u međuspremnik": the same rows and explanations as on the screen. */
export function digestText(rows: readonly Indicator[]): string {
  return rows.map((r) => [`${t.title[r.id]}: ${r.value ?? t.unavailable}`, r.detail, r.explain].filter(Boolean).join("\n")).join("\n\n");
}
