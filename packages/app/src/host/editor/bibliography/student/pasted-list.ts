import { MAX_DOCUMENT_SOURCES } from "@/domain/document/schema";
import { toDocumentSource, type RefRecord } from "./import-refs";

type Source = Record<string, unknown>;
export type ListRow = { line: string } & (
  | { problem: "unrecognized" | "duplicate" | "invalid" }
  | { source: Source; matches: number; ambiguous: boolean }
);

const normalize = (value: string) => value.normalize("NFC").toLocaleLowerCase("hr").replace(/\s+/gu, " ").trim();
const titleKey = (source: Source) => String(source.year) + "|" + normalize(String(source.title));
const authorKey = (family: string, year: unknown) => normalize(family) + "|" + String(year);

// Only accept a single named author and explicit publication details.
// An unrecognized row stays visible and can be corrected in the original text.
function parseLine(line: string): RefRecord | null {
  if (line.length > 2000) return null;
  const text = line.replace(/^(?:\[\d+\]|\d+[.)]|[•-])\s*/u, "").replace(/\s+/gu, " ").trim();
  const match = /^([\p{L}\p{M}’' -]+), ([\p{L}\p{M}.’' -]+) \((\d{4})\)\.? (.+)$/u.exec(text);
  if (!match) return null;
  const [, family, given, year, rest] = match;
  const parts = rest!.replace(/\.$/, "").split(". ");
  if (parts.length !== 2) return null;
  const base = {
    authors: [{ kind: "person" as const, family: family!.trim(), given: given!.trim() }],
    year: Number(year), title: parts[0]!.trim(),
  };
  const publication = parts[1]!;
  const article = /^([^,]+), (\d+)(?:\((\d+)\))?, (\d+\s*[-–]\s*\d+)$/u.exec(publication);
  if (article) return { ...base, type: "article", journal: article[1], volume: article[2], issue: article[3], pages: article[4] };
  const book = /^([\p{L}\p{M}’' -]+): ([^:]+)$/u.exec(publication);
  return book ? { ...base, type: "book", place: book[1], publisher: book[2] } : null;
}

export function previewList(text: string, existing: readonly Source[], work: string, newId: () => string) {
  const lines: string[] = [];
  for (const [line] of text.matchAll(/[^\r\n\u2028\u2029]+/gu)) {
    if (!line.trim()) continue;
    if (lines.length >= MAX_DOCUMENT_SOURCES) return null;
    lines.push(line.trim());
  }
  const seen = new Set(existing.map(titleKey));
  const counts = new Map<string, number>();
  const authors = new Map<string, number>();
  for (const match of work.matchAll(/\(([\p{L}\p{M}’' \u00a0-]+),[ \t\u00a0]*(\d{4})\)/gu)) {
    const key = authorKey(match[1]!, match[2]);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  function sourceKey(entry: Source) {
    const person = Array.isArray(entry.authors) && entry.authors[0];
    const family = person?.family ?? person?.name;
    return typeof family === "string" ? authorKey(family, entry.year) : "";
  }
  function countAuthor(entry: Source) {
    const key = sourceKey(entry);
    authors.set(key, (authors.get(key) ?? 0) + 1);
  }
  existing.forEach(countAuthor);
  const rows: ListRow[] = lines.map((line) => {
    const record = parseLine(line);
    if (!record) return { line, problem: "unrecognized" };
    const source = toDocumentSource(record, newId(), "");
    if (!source) return { line, problem: "invalid" };
    const title = titleKey(source);
    if (seen.has(title)) return { line, problem: "duplicate" };
    seen.add(title);
    countAuthor(source);
    return { line, source, matches: counts.get(sourceKey(source)) ?? 0, ambiguous: false };
  });
  for (const row of rows) {
    if ("source" in row) row.ambiguous = (authors.get(sourceKey(row.source)) ?? 0) > 1;
  }
  return rows;
}
