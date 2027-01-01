import type { CanonicalDocumentV4Plus } from "../document/document/schema";

/**
 * No editor schema here has the `indexTerm` mark yet: a document or step that
 * holds one must not be written into an editor or replayed.
 */
export function holdsIndexTerm(value: unknown): boolean {
  // Quotes inside a text are escaped, so only a real `type` property matches.
  return JSON.stringify(value)?.includes('"type":"indexTerm"') ?? false;
}

/** The document without its index entries, which are not shown: for read-only display only. */
export function withoutIndexTerms<T extends CanonicalDocumentV4Plus>(doc: T): T {
  if (!holdsIndexTerm(doc)) return doc;
  return JSON.parse(JSON.stringify(doc), (key, value: unknown) =>
    key === "marks" && Array.isArray(value)
      ? value.filter((mark: unknown) => (mark as { type?: unknown } | null)?.type !== "indexTerm")
      : value) as T;
}
