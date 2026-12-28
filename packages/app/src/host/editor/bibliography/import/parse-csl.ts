import type { Author, RefRecord } from "../student/import-refs";

function cslAuthor(v: unknown): Author | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  const s = (k: string) => (typeof o[k] === "string" ? (o[k] as string).trim() : "");
  if (s("family")) return { kind: "person", family: s("family"), given: s("given") };
  return s("literal") ? { kind: "organization", name: s("literal") } : s("name") ? { kind: "organization", name: s("name") } : null;
}

/** CSL-JSON: an array of items, or one item; `null` when the text is not JSON of that shape. */
export function parseCslJson(text: string, strict = false): RefRecord[] | null {
  let data: unknown;
  try { data = JSON.parse(text.replace(/^﻿/, "")); } catch { return null; }
  const items = Array.isArray(data) ? data : typeof data === "object" && data !== null ? [data] : null;
  if (!items) return null;
  const out: RefRecord[] = [];
  for (const item of items) {
    if (typeof item !== "object" || item === null) return null;
    const o = item as Record<string, unknown>;
    const str = (k: string) => (typeof o[k] === "string" ? (o[k] as string).trim() : undefined) || undefined;
    const people = (k: string) => (Array.isArray(o[k]) ? (o[k] as unknown[]).map(cslAuthor).filter((a): a is Author => a !== null) : []);
    const parts = (o.issued as { "date-parts"?: unknown } | undefined)?.["date-parts"];
    const rawYear = Array.isArray(parts) && Array.isArray(parts[0]) ? parts[0][0] : undefined;
    const year = typeof rawYear === "number" ? rawYear : typeof rawYear === "string" && /^\d{4}$/.test(rawYear) ? Number(rawYear) : undefined;
    const kind = str("type") ?? "";
    const chapter = kind === "chapter" || kind === "paper-conference";
    const article = ["article", "article-journal", "article-magazine", "article-newspaper"].includes(kind);
    out.push({
      type: article ? "article" : chapter ? "chapter" : kind === "webpage" ? "web" : strict && kind !== "book" ? "unsupported" : "book",
      authors: people("author"), editors: people("editor"), year, title: str("title"),
      ...(chapter ? { bookTitle: str("container-title") } : { journal: str("container-title") }), volume: str("volume"), issue: str("issue"), pages: str("page"),
      publisher: str("publisher"), place: str("publisher-place"), url: str("URL"), doi: str("DOI"),
    });
  }
  return out;
}
