/**
 * ED-POB-28: when two records are the same source, what they disagree about, and joining them. Two known DOIs decide
 * alone; otherwise the year and the normalised title only make a possible double, which the student settles. Pure.
 */
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { protectedSource } from "../../sources-mention/source-preservation";
import { changeCellCitations } from "../../sources-mention/cell-citations";
import { changeFootnoteCitations } from "../../sources-mention/footnote-citations";
import { bibliographyStudentHr as t } from "./messages.hr";

type Raw = Record<string, unknown>;

/** The title without case, accents, punctuation and doubled spaces. */
export function titleKey(title: unknown): string {
  const text = String(title ?? "").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").replaceAll("Đ", "d").toLocaleLowerCase("hr");
  return text.replace(/[^\p{L}\p{N}]+/gu, " ").trim() || text.trim();
}

/** The DOI alone, in small letters (a DOI ignores case), from "10.…", "doi:10.…" or a doi.org address. */
export function doiOf(value: unknown): string | null {
  const m = /^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)?(10\.\d{4,9}\/\S+)$/iu.exec(String(value ?? "").trim());
  return m ? m[1]!.toLowerCase() : null;
}
const ownDoi = (record: Raw) => doiOf(record.doi) ?? doiOf(record.url);

export type Known = { raw: Raw; doi: string | null; key: string };
/** A source to compare with; `record` is what it was imported from, which still has the DOI the document cannot keep. */
export const known = (raw: Raw, record: Raw = raw): Known => ({ raw, doi: ownDoi(record), key: titleKey(raw.title) });

/** Prefer an exact DOI anywhere in the pool. Without one, keep the first possible title and year match. */
export function findTwin(record: Raw, pool: readonly Known[]): Raw | null {
  const doi = ownDoi(record);
  const key = titleKey(record.title).slice(0, 30);
  let possible: Raw | null = null;
  for (const other of pool) {
    if (doi !== null && other.doi !== null) {
      if (doi === other.doi) return other.raw;
      continue;
    }
    if (possible || !key || other.key.slice(0, 30) !== key) continue;
    if (record.year === undefined || record.year === other.raw.year) {
      if (doi === null) return other.raw;
      possible = other.raw;
    }
  }
  return possible;
}

const FIELDS: Record<string, readonly [string, string][]> = {
  book: [["place", t.fieldPlace], ["publisher", t.fieldPublisher]],
  article: [["journal", t.fieldJournal], ["volume", t.fieldVolume], ["issue", t.fieldIssue], ["pages", t.fieldPages]],
  chapter: [["bookTitle", t.fieldBookTitle], ["place", t.fieldPlace], ["publisher", t.fieldPublisher], ["pages", t.fieldPages]],
  web: [["url", t.fieldUrl]],
};
const literal = (v: unknown) => String(v ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase("hr");
const people = (v: unknown) => (Array.isArray(v) ? v : []).map((a: Raw) => literal([a.family, a.given, a.name].filter(Boolean).join(" "))).join(";");

/** What `from` would add to `into` (fields that are empty there) and where the two say different things. */
export function compareSources(into: Raw, from: Raw): { gains: Raw; gained: string[]; differs: string[] } {
  const gains: Raw = {};
  const gained: string[] = [];
  const differs: string[] = [];
  if (from.type !== into.type) differs.push(t.fieldType);
  if (people(from.authors) && people(from.authors) !== people(into.authors)) differs.push(t.fieldAuthor);
  if (from.year !== undefined && from.year !== into.year) differs.push(t.fieldYear);
  if (literal(from.title) && literal(from.title) !== literal(into.title)) differs.push(t.fieldTitle);
  if (from.type === into.type) for (const [key, name] of FIELDS[String(into.type)] ?? []) {
    if (!literal(from[key])) continue;
    if (!literal(into[key])) { gains[key] = from[key]; gained.push(name); }
    else if (literal(from[key]) !== literal(into[key])) differs.push(name);
  }
  return { gains, gained, differs };
}

/** What the source says beside its author, year and title, to tell two alike entries apart. */
export const sourceDetails = (raw: Raw): string => (FIELDS[String(raw.type)] ?? [])
  .filter(([key]) => literal(raw[key])).map(([key, name]) => `${name}: ${String(raw[key])}`).join(", ");

/**
 * Joins two sources of the work in one step that undo takes back whole: the citations of `dropId`, those in footnotes and table cells too,
 * point at `keepId` (their pages stay), its empty fields are filled, and `dropId` leaves the list. Null when either is no longer there.
 */
export function mergeSourcesTransaction(state: EditorState, keepId: string, dropId: string): Transaction | null {
  const sources: unknown = state.doc.attrs.sources;
  if (!Array.isArray(sources) || keepId === dropId) return null;
  const find = (id: string) => (sources as (Raw | null)[]).find((s) => s?.id === id);
  const keep = find(keepId);
  const drop = find(dropId);
  if (!keep || !drop || protectedSource(state.doc, drop, keep)) return null;
  const tr = state.tr;
  state.doc.descendants((node, pos) => {
    if (node.type.name === "citation" && node.attrs.sourceId === dropId) tr.setNodeMarkup(pos, null, { ...node.attrs, sourceId: keepId });
    changeCellCitations(tr, pos, node, dropId, (citation) => ({ ...citation, sourceId: keepId as typeof citation.sourceId }));
    changeFootnoteCitations(tr, pos, node, dropId, (citation) => ({ ...citation, sourceId: keepId as typeof citation.sourceId }));
  });
  const joined = { ...keep, ...compareSources(keep, drop).gains };
  return tr.setDocAttribute("sources", (sources as (Raw | null)[]).filter((s) => s?.id !== dropId).map((s) => (s?.id === keepId ? joined : s)));
}
