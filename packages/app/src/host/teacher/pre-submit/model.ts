// Pure rules of the N-07 "Prije predaje" panel and the fallback ("zamjenski") state (WEB-2156).
// Only what the server states is shown; a fact it does not give is said as unavailable, never invented (B-6).
import { DEFAULT_STAMP, type Stamp } from "../../settings/region/region";
import type { CanonicalDocumentV4Plus, DocumentNodeV4, VersionedDocument } from "../../../../../editor-core/src/document/document";
import { deriveChapters } from "../../../../../editor-core/src/document/document/chapters";
import { buildElements } from "../text-elements/model";
import type { SubmittedRead } from "./read";
import { preSubmitMessages as text } from "./messages.hr";

export type PasteRow = { readonly at: { readonly from: string; readonly to: string }; readonly characters: number };

/** The part of the process summary this panel uses (a subset of ProcessSummaryV1). */
export type SummaryFacts = {
  readonly pastes: { readonly listedAboveCharacters: number; readonly listed: readonly PasteRow[] };
};

export type PreSubmit = {
  readonly pasted: { readonly rows: readonly string[]; readonly none: string | null; readonly basis: string | null };
  readonly form: string;
};

const characters = (n: number): string => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "znak" : "znakova"}`;

export function preSubmit(summary: SummaryFacts, stamp: Stamp = DEFAULT_STAMP): PreSubmit {
  const { listed, listedAboveCharacters } = summary.pastes;
  return {
    pasted: {
      rows: listed.map((p) => `${stamp.dateTime(p.at.from)}, ${characters(p.characters)}`),
      none: listed.length === 0 ? text.pastedNone(characters(listedAboveCharacters)) : null,
      basis: listed.length === 0 ? null : text.pastedBasis(`${listedAboveCharacters} znakova`),
    },
    form: text.formNotRun,
  };
}

/**
 * The fallback procedure after an unfinished submission. The server returns no such state yet (no variant in
 * teacher.submission-receipt.get), so every read is "unavailable"; `unfinished` is the shape the panel draws once it does.
 */
export type Fallback = { readonly kind: "unfinished"; readonly requestedAt: string } | { readonly kind: "unavailable" };

export const fallbackText = (fallback: Fallback, stamp: Stamp = DEFAULT_STAMP): { readonly title: string | null; readonly body: string } =>
  fallback.kind === "unfinished"
    ? { title: text.fallbackTitle, body: text.fallbackBody(stamp.dateTime(fallback.requestedAt)) }
    : { title: null, body: text.fallbackUnavailable };

/** Shown for a submitted work whose receipt is not signed yet or could not be read; never for a confirmed receipt. */
export const showFallback = (receipt: "potvrdeno" | "ceka" | "error" | "loading" | "none"): boolean =>
  receipt === "ceka" || receipt === "error";

/** Open places for a source, read from the versioned document: a list, an honest "none", or "unavailable" (never a guess). */
export type Places =
  | { readonly kind: "loading" | "unavailable" | "none" }
  | { readonly kind: "places"; readonly rows: readonly string[] };

/**
 * A v4 or v5 document as the text blocks `buildElements` reads: the paragraphs of a box stand in its place; a table,
 * image, formula, code block and page break take no citation and no paragraph number.
 */
function textOf(doc: CanonicalDocumentV4Plus): VersionedDocument {
  const nodes = doc.nodes.flatMap((node: DocumentNodeV4) => (node.type === "box" ? node.children : [node])).flatMap((node) =>
    node.type === "paragraph" || node.type === "heading" || node.type === "bulletItem" || node.type === "orderedItem" || node.type === "quote"
      ? [{ ...node, children: node.children.filter((child) => child.type !== "inlineFormula" && child.type !== "field") }]
      : []);
  return { schemaVersion: 3, nodes, sources: doc.sources } as unknown as VersionedDocument;
}

/**
 * One row per citation whose source the document does not hold, as "2. Teorijski okvir, odlomak 4": the chapter
 * (shared numbering) it sits under and its paragraph number there (prototype `beforePanel`). Before any heading the row is "Odlomak N".
 */
export function openPlaces(source: VersionedDocument | CanonicalDocumentV4Plus): readonly string[] {
  const doc = source.schemaVersion === 4 || source.schemaVersion === 5 ? textOf(source) : source;
  const rows: string[] = [];
  // Heading numbers come from the shared chapter projection ("1", "1.1", "2"), keyed by the heading's block id.
  const chapters = new Map(deriveChapters(doc).chapters.map((c) => [c.blockId as string, `${c.number}. ${c.title}`]));
  let title: string | null = null;
  let paragraph = 0;
  for (const block of buildElements(doc).blocks) {
    if (block.type === "heading") { title = chapters.get(block.id) ?? null; paragraph = 0; continue; }
    paragraph += 1;
    for (const piece of block.pieces) {
      if (piece.kind === "open") rows.push(title === null ? text.placeNoHeading(paragraph) : text.place(title, paragraph));
    }
  }
  return rows;
}

export type Advice = "conclusion" | "sources" | "cover";

/**
 * OC-35: what a submitted document lacks, one piece of advice each; never a score and never a block on submitting.
 * The conclusion is looked for in the chapter titles. The cover is asked of v4 and v5 only: older documents have no
 * field for it, so nothing is claimed about them.
 */
export function adviceFor(source: VersionedDocument | CanonicalDocumentV4Plus): readonly Advice[] {
  const current = source.schemaVersion === 4 || source.schemaVersion === 5;
  const doc = current ? textOf(source) : source;
  const concluded = deriveChapters(doc).chapters.some((chapter) => /zaklju|conclusion/iu.test(chapter.title));
  const sources = (source as { sources?: readonly unknown[] }).sources ?? [];
  return [
    ...(concluded ? [] : ["conclusion" as const]),
    ...(sources.length > 0 ? [] : ["sources" as const]),
    ...(current && source.cover === undefined ? ["cover" as const] : []),
  ];
}

/** A failed, signed-out or missing read is "unavailable", never "none" (B-6); only a read document or an empty one may say "none". */
export function placesFromRead(read: SubmittedRead | null): Places {
  if (read === null) return { kind: "loading" };
  if (read.kind === "empty") return { kind: "none" };
  if (read.kind !== "document") return { kind: "unavailable" };
  const rows = openPlaces(read.document);
  return rows.length === 0 ? { kind: "none" } : { kind: "places", rows };
}
