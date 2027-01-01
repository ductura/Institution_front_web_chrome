// The glossary store, kept apart from the review model so that what reads terms at start does not pull the checks in (IDE-B6).
export const MAX_TERMS = 200;
export const MAX_TERM_LENGTH = 80;
export const MAX_DEFINITION_LENGTH = 500;

// The glossary is the student's own list, kept beside the work in this browser.
export type Term = { readonly term: string; readonly definition: string };
export type TermStorage = Pick<Storage, "getItem" | "setItem">;
export const termsKey = (workId: string) => `ductura.editor.glossary:${workId}`;

export function loadTerms(storage: TermStorage | null, workId: string): Term[] {
  if (!storage) return [];
  try {
    const parsed: unknown = JSON.parse(storage.getItem(termsKey(workId)) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((x): Term[] => {
      const o = x as { term?: unknown; definition?: unknown };
      return typeof o?.term === "string" && typeof o.definition === "string" && o.term.trim() !== ""
        ? [{ term: o.term.slice(0, MAX_TERM_LENGTH), definition: o.definition.slice(0, MAX_DEFINITION_LENGTH) }] : [];
    }).slice(0, MAX_TERMS);
  } catch { return []; }
}

export function saveTerms(storage: TermStorage | null, workId: string, terms: readonly Term[]): boolean {
  if (!storage) return false;
  try { storage.setItem(termsKey(workId), JSON.stringify(terms)); return true; } catch { return false; }
}
