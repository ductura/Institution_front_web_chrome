import { orderedListNumbers } from "../../../../../../editor-core/src/lists/numbering";
import { referencesHeading } from "../../lekta-core/references-heading";
import type { Node } from "@tiptap/pm/model";
import { MAX_DOCUMENT_SOURCES } from "@/domain/document/schema";
import { toDocumentSource, type Author, type RefRecord } from "./import-refs";

// An absent page means "jump only". An empty page is a whole citation without a locator.
export type CitationPosition = { from: number; to: number; page?: string };
type Source = Record<string, unknown>;
export type ListRow = { line: string } & (
  | { problem: "unrecognized" | "duplicate" | "invalid" }
  // `positions` are found by author and year, `numbered` by the number the list itself writes before the entry.
  | { source: Source; matches: number; positions: CitationPosition[]; numbered: CitationPosition[]; ambiguous: boolean }
);

// ED-POB-110: a Word import can retain the bibliography as a heading and ordinary
// paragraphs. Read it only on request, never flatten objects or guess between sections.
export function bibliographyText(doc: Node, limit: number): string | null {
  let found = false;
  let reading = false;
  let size = 0;
  const entries: { type: string; text: string }[] = [];
  for (const block of doc.children) {
    if (block.type.name === "heading") {
      reading = referencesHeading([{ kind: "heading", text: block.textContent.trim() }]) === 0;
      if (reading && found) return null;
      if (reading) found = true;
    } else if (reading) {
      const type = block.type.name;
      size += block.content.size + (entries.length ? 1 : 0);
      if (size > limit || block.attrs.level > 0 || !["paragraph", "bulletItem", "orderedItem"].includes(type)) return null;
      if (block.children.some((child) => !child.isText)) return null;
      entries.push({ type, text: block.textContent });
    }
  }
  // Imported numbered items store no literal prefix. Use the same numbering as export.
  const numbers = orderedListNumbers(entries);
  const text = entries.map((entry, i) => numbers[i] ? numbers[i] + " " + entry.text : entry.text).join("\n").trim();
  return text && text.length <= limit ? text : null;
}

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
    const match = /^([\p{L}\p{M}’' &-]+?\.?)(?:, ?| )(\d{4})(?:(?:: ?|, ?str\. ?)(\d+(?: ?[–-] ?\d+)?))?$/u.exec(label);
    if (!match) return [];
    const names = match[1]!.replace(/ (?:&|and) /u, " i ").replace(/ (?:et al|i sur)\.?$/u, " i sur.");
    const key = authorKey(names, match[2]);
    // A standalone citation owns both parentheses. Siblings share them.
    const from = members.length === 1 ? open : cursor + raw.indexOf(member);
    const to = from + (members.length === 1 ? inner.length + 2 : member.length);
    results.push({ key, from, to, page: members.length === 1 ? match[3] ?? "" : undefined });
    cursor += raw.length + 1;
  }
  return results;
}

// "Kos (2022)": the name stands before parentheses that hold only the year and perhaps a page.
type Narrative = { before: string; start: number; end: number; year: string };
const YEAR_ONLY = /^(\d{4})(?:(?:: ?|, ?str\. ?)\d+(?: ?[–-] ?\d+)?)?$/u;

// There is no citation node for this form, so it is only shown: linking it would write the name twice.
// A name that follows another author ("Marić i Kos", "Marić, Kos") is part of a longer byline.
function narrativeHits(found: readonly Narrative[], key: string): CitationPosition[] {
  const at = key.lastIndexOf("|");
  if (at < 1) return [];
  const name = key.slice(0, at).replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")
    .replace(/ i sur\\\.$/u, " (?:et al\\.?|i sur\\.?)").replace(/ i (?!sur)/u, " (?:i|&|and) ").replace(/ /gu, "\\s+");
  const written = new RegExp(`(?<![\\p{L}\\p{M}’'-])${name}\\s*$`, "iu");
  return found.flatMap(({ before, start, end, year }) => {
    const match = year === key.slice(at + 1) ? written.exec(before) : null;
    if (!match || !/^(?:\p{Ll}+\s+)?\p{Lu}/u.test(match[0])) return [];
    if (/\p{Lu}[\p{L}\p{M}’'-]*(?:,|\s+(?:i|&|and))\s+$/u.test(before.slice(0, match.index))) return [];
    return [{ from: start + match.index, to: end }];
  });
}

// The number a list writes before its entry: "[1]", "1." or "1)". Never counted from the order of the lines.
const listNumber = (line: string) => {
  const match = /^(?:\[(\d{1,3})\]|(\d{1,3})[.)])\s/u.exec(line);
  return match ? Number(match[1] ?? match[2]) : null;
};

// "[1]", "[1, str. 5]", "[1: 5]" and the group "[1, 3]". A range is left alone.
const NUMBERED = /\[(\d{1,3}(?:[,;] ?\d{1,3})*)(?:(?:: ?|, ?str\. ?)(\d+(?: ?[–-] ?\d+)?))?\]/gu;

// A bracket that opens a block is its list label; one next to a letter, a digit, another bracket or an
// operator is an index or a part of a formula. Such a bracket is never suggested.
function numberedGroup(text: string, match: RegExpExecArray, known: ReadonlySet<number>) {
  const before = text.slice(0, match.index), after = text.slice(match.index + match[0].length);
  if (!/[\s.,;:!?"'”“„»«’(]$/u.test(before) || /(?:^|[\p{Sm}*/-])\s*$/u.test(before)) return null;
  if (/^[\p{L}\p{N}_[(]/u.test(after) || /^\s*[\p{Sm}*/]/u.test(after)) return null;
  const numbers = match[1]!.split(/[,;] ?/u).map(Number);
  return numbers.every((number) => known.has(number)) ? numbers : null;
}

// Resolve offsets in each textblock. Mark changes do not break a citation,
// but an inline atom or a paragraph boundary must never be crossed.
function citationPositions(work: string | Node, known: ReadonlySet<number>) {
  const positions = new Map<string, CitationPosition[]>();
  const numbered = new Map<number, CitationPosition[]>();
  const narrative: Narrative[] = [];
  function scanNumbers(text: string, start: number, canLink: boolean) {
    for (const match of text.matchAll(NUMBERED)) {
      const numbers = numberedGroup(text, match, known);
      if (!numbers) continue;
      const before = text.slice(0, match.index);
      const nested = before.split("(").length > before.split(")").length;
      const from = start + match.index, to = from + match[0].length;
      for (const number of numbers) {
        const hits = numbered.get(number) ?? [];
        // One citation names one source, so a group and a note in parentheses are only shown.
        hits.push(canLink && !nested && numbers.length === 1 ? { from, to, page: match[2] ?? "" } : { from, to });
        numbered.set(number, hits);
      }
    }
  }
  function scan(text: string, start: number, canLink = false, numbers = true) {
    if (numbers && known.size) scanNumbers(text, start, canLink);
    let cursor = 0, depth = 0;
    for (const group of text.matchAll(/\(([^()\r\n\u2028\u2029]+)\)/gu)) {
      // A match inside a parenthetical note is useful for navigation only.
      for (; cursor < group.index; cursor++) {
        if (text[cursor] === "(") depth++;
        if (text[cursor] === ")") depth = Math.max(0, depth - 1);
      }
      cursor += group[0].length;
      const year = numbers ? YEAR_ONLY.exec(group[1]!.trim())?.[1] : undefined;
      if (year) narrative.push({ before: text.slice(0, group.index), start, end: start + cursor, year });
      for (const { key, from, to, page } of citationGroup(group[1]!, start + group.index)) {
        const hits = positions.get(key) ?? [];
        hits.push(canLink && !depth && page !== undefined ? { from, to, page } : { from, to });
        positions.set(key, hits);
      }
    }
  }
  if (typeof work === "string") { scan(work, 0); return { positions, numbered, narrative }; }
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
    // Brackets in code are code, and after the references heading they number the entries themselves.
    const numbers = !node.type.spec.code && node.type.name !== "heading" && (references < 0 || work.resolve(pos).index(0) < references);
    scan(text, pos + 1, canLink, numbers);
    return false;
  });
  return { positions, numbered, narrative };
}

export function previewList(text: string, existing: readonly Source[], work: string | Node, newId: () => string) {
  const lines: string[] = [];
  for (const [line] of text.matchAll(/[^\r\n\u2028\u2029]+/gu)) {
    if (!line.trim()) continue;
    if (lines.length >= MAX_DOCUMENT_SOURCES) return null;
    lines.push(line.trim());
  }
  const seen = new Set(existing.map(titleKey));
  const labels = lines.map(listNumber);
  // A number written twice names no entry.
  const known = new Set(labels.filter((n): n is number => n !== null && labels.indexOf(n) === labels.lastIndexOf(n)));
  const { positions, numbered, narrative } = citationPositions(work, known);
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
  const rows: ListRow[] = lines.map((line, i) => {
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
    const key = sourceKey(source);
    const hits = [...(positions.get(key) ?? []), ...narrativeHits(narrative, key)].sort((a, b) => a.from - b.from);
    const number = labels[i];
    const byNumber = number == null ? [] : numbered.get(number) ?? [];
    return { line, source, matches: hits.length + byNumber.length, positions: hits, numbered: byNumber, ambiguous: false };
  });
  for (const row of rows) {
    if (!("source" in row)) continue;
    const key = sourceKey(row.source);
    row.ambiguous = unresolved.has(key) || (authors.get(key)?.size ?? 0) > 1 || maybeInUnread(row.source);
  }
  return rows;
}
