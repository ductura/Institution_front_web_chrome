import { referencesHeading } from "../../lekta-core/references-heading";
import type { Node } from "@tiptap/pm/model";
import { MAX_DOCUMENT_SOURCES } from "@/domain/document/schema";
import { toDocumentSource, type Author, type RefRecord } from "./import-refs";

// An absent page means "jump only". An empty page is a whole citation without a locator.
export type CitationPosition = { from: number; to: number; page?: string };
type Source = Record<string, unknown>;
export type ListRow = { line: string } & (
  | { problem: "unrecognized" | "duplicate" | "invalid" }
  | { source: Source; matches: number; positions: CitationPosition[]; ambiguous: boolean }
);

const normalize = (value: string) => value.normalize("NFC").toLocaleLowerCase("hr").replace(/\s+/gu, " ").trim();
const titleKey = (source: Source) => String(source.year) + "|" + normalize(String(source.title));
const authorKey = (family: string, year: unknown) => normalize(family) + "|" + String(year);

// Each person must supply a complete family, given pair. Never drop a fragment
// or turn an abbreviated contributor list into a single person's given name.
function parseAuthors(byline: string): Author[] | null {
  const people: Author[] = [];
  for (const group of byline.split(/; |,? (?:i|&) /u)) {
    const parts = group.split(", ");
    if (parts.length % 2 !== 0) return null;
    for (let i = 0; i < parts.length; i += 2) {
      const family = parts[i]!;
      const given = parts[i + 1]!;
      if (!/^\p{L}[\p{L}\p{M}’' -]*$/u.test(family) || !/^\p{L}[\p{L}\p{M}.’' -]*$/u.test(given)) return null;
      if (/(?:^| )(?:et al\.?|i sur\.?|and)(?: |$)/iu.test(given) || /(?:^| )i$/u.test(given)) return null;
      people.push({ kind: "person", family, given });
    }
  }
  return people;
}

// An unrecognized row stays visible and can be corrected in the original text.
function parseHeader(line: string) {
  if (line.length > 2000) return null;
  const text = line.replace(/^(?:\[\d+\]|\d+[.)]|[•-])\s*/u, "").replace(/\s+/gu, " ").trim();
  const match = /^([^()]+) \((\d{4})\)\.? (.+)$/u.exec(text);
  if (!match) return null;
  const [, byline, year, rest] = match;
  const authors = parseAuthors(byline!);
  if (!authors) return null;
  return { authors, year: Number(year), rest: rest! };
}

function parsePublication({ authors, year, rest }: NonNullable<ReturnType<typeof parseHeader>>): RefRecord | null {
  const parts = rest.replace(/\.$/, "").split(". ");
  if (parts.length !== 2) return null;
  const base = {
    authors,
    year, title: parts[0]!.trim(),
  };
  const publication = parts[1]!;
  const article = /^([^,]+), (\d+)(?:\((\d+)\))?, (\d+\s*[-–]\s*\d+)$/u.exec(publication);
  if (article) return { ...base, type: "article", journal: article[1], volume: article[2], issue: article[3], pages: article[4] };
  const book = /^([\p{L}\p{M}’' -]+): ([^:]+)$/u.exec(publication);
  return book ? { ...base, type: "book", place: book[1], publisher: book[2] } : null;
}

// Keep original UTF-16 offsets even when spacing in a pasted citation varies.
// Reject partial groups, year suffixes and free-form notes instead of guessing.
function citationGroup(inner: string, open: number) {
  const members = inner.split(";");
  const results: Array<CitationPosition & { key: string }> = [];
  let cursor = open + 1;
  for (const raw of members) {
    const member = raw.trim();
    const label = member.replace(/\s+/gu, " ");
    const match = /^([\p{L}\p{M}’' &-]+\.?), ?(\d{4})(?:(?:: ?|, ?str\. ?)(\d+(?: ?[–-] ?\d+)?))?$/u.exec(label);
    if (!match) return [];
    const key = authorKey(match[1]!.replace(" & ", " i "), match[2]);
    // A standalone citation owns both parentheses. Siblings share them.
    const from = members.length === 1 ? open : cursor + raw.indexOf(member);
    const to = from + (members.length === 1 ? inner.length + 2 : member.length);
    results.push({ key, from, to, page: members.length === 1 ? match[3] ?? "" : undefined });
    cursor += raw.length + 1;
  }
  return results;
}

// Resolve offsets in each textblock. Mark changes do not break a citation,
// but an inline atom or a paragraph boundary must never be crossed.
function citationPositions(work: string | Node) {
  const positions = new Map<string, CitationPosition[]>();
  function scan(text: string, start: number, canLink = false) {
    let cursor = 0, depth = 0;
    for (const group of text.matchAll(/\(([^()\r\n\u2028\u2029]+)\)/gu)) {
      // A match inside a parenthetical note is useful for navigation only.
      for (; cursor < group.index; cursor++) {
        if (text[cursor] === "(") depth++;
        if (text[cursor] === ")") depth = Math.max(0, depth - 1);
      }
      cursor += group[0].length;
      for (const { key, from, to, page } of citationGroup(group[1]!, start + group.index)) {
        const hits = positions.get(key) ?? [];
        hits.push(canLink && !depth && page !== undefined ? { from, to, page } : { from, to });
        positions.set(key, hits);
      }
    }
  }
  if (typeof work === "string") { scan(work, 0); return positions; }
  const references = referencesHeading(work.children.map((node) => ({
    kind: node.type.name, text: node.type.name === "heading" ? node.textContent : "",
  })));
  work.descendants((node, pos, container, index) => {
    const canLink = container === work && node.type.name === "paragraph" && (references < 0 || index < references);
    if (!node.isTextblock) return;
    // Keep parenthesis depth across inline objects. A placeholder cannot match
    // a citation member, and its width preserves the original ProseMirror offsets.
    let text = "";
    node.forEach((child) => {
      text += child.isText ? child.text! : "\uFFFC".repeat(child.nodeSize);
    });
    scan(text, pos + 1, canLink);
    return false;
  });
  return positions;
}

export function previewList(text: string, existing: readonly Source[], work: string | Node, newId: () => string) {
  const lines: string[] = [];
  for (const [line] of text.matchAll(/[^\r\n\u2028\u2029]+/gu)) {
    if (!line.trim()) continue;
    if (lines.length >= MAX_DOCUMENT_SOURCES) return null;
    lines.push(line.trim());
  }
  const seen = new Set(existing.map(titleKey));
  const positions = citationPositions(work);
  const authors = new Map<string, Set<string>>();
  function sourceKey(entry: Source) {
    if (!Array.isArray(entry.authors) || !entry.authors.length) return "";
    const names = entry.authors.map((person) => person?.family ?? person?.name);
    if (names.some((name) => typeof name !== "string")) return "";
    // The local style uses both surnames for a pair, and "i sur." for three or more.
    const label = names.length > 2 ? names[0] + " i sur." : names.join(" i ");
    return authorKey(label, entry.year);
  }
  function countAuthor(entry: Source) {
    const key = sourceKey(entry);
    if (!key || !Array.isArray(entry.authors)) return;
    // The title check may skip a distinct byline, publication or edition.
    // Count both works for ambiguity, but count a repeated paste only once.
    const works = authors.get(key) ?? new Set<string>();
    const byline = entry.authors.map((p) => [p.family, p.given, p.name]);
    const publication = entry.type === "article"
      ? [entry.journal, entry.volume, entry.issue, String(entry.pages ?? "").replace(/\s*[-–]\s*/gu, "-")]
      : [entry.place, entry.publisher];
    works.add(normalize(JSON.stringify([titleKey(entry), byline, entry.type, publication])));
    authors.set(key, works);
  }
  existing.forEach(countAuthor);
  // An unsupported edition can still match the citation. Never infer that
  // the remaining book is the only one with that byline and year.
  const unresolved = new Set<string>();
  // A line whose byline or year cannot be read ("(ur.)", "2022b") may still be the cited work.
  const unread: string[] = [];
  const maybeInUnread = ({ authors: people, year }: Source) => {
    const first = Array.isArray(people) ? people[0]?.family ?? people[0]?.name : undefined;
    if (typeof first !== "string") return false;
    const name = normalize(first).replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
    const named = new RegExp(`(?<![\\p{L}\\p{M}])${name}(?![\\p{L}\\p{M}])`, "u");
    const dated = new RegExp(`(?<!\\d)${String(year)}(?!\\d)`, "u");
    return unread.some((line) => named.test(line) && dated.test(line));
  };
  const rows: ListRow[] = lines.map((line) => {
    const header = parseHeader(line);
    if (!header) {
      unread.push(normalize(line));
      return { line, problem: "unrecognized" };
    }
    const record = parsePublication(header);
    if (!record) {
      unresolved.add(sourceKey(header));
      return { line, problem: "unrecognized" };
    }
    const source = toDocumentSource(record, newId(), "");
    if (!source) {
      unresolved.add(sourceKey(header));
      return { line, problem: "invalid" };
    }
    const title = titleKey(source);
    countAuthor(source);
    if (seen.has(title)) return { line, problem: "duplicate" };
    seen.add(title);
    const hits = positions.get(sourceKey(source)) ?? [];
    return { line, source, matches: hits.length, positions: hits, ambiguous: false };
  });
  for (const row of rows) {
    if (!("source" in row)) continue;
    const key = sourceKey(row.source);
    row.ambiguous = unresolved.has(key) || (authors.get(key)?.size ?? 0) > 1 || maybeInUnread(row.source);
  }
  return rows;
}
