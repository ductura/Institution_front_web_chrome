// DOD-E5 (D-332): the citation style a submitted work is shown in. teacher.work-citation-style-second.get names
// the style kept at the submission, so a later change of the institution's setting never re-forms submitted work.
// No network primitive here: the transport is createApi's, passed in by the page.
import type { CitationStyle } from "../../../../../editor-core/src/document/citation/index.ts";
import { citationStyleOf, DEFAULT_STYLE_ID, footnoteStyle, FOOTNOTE_STYLE_ID } from "../../editor/citation-styles/catalog";
import type { ApiCall } from "../../shared/api-call";

/** How citations are formed. With `footnotes` (fusnota) each citation is a numbered note, formed by `style`. */
export type ReferenceStyle = { readonly style: CitationStyle; readonly footnotes: boolean };

export const DEFAULT_REFERENCE_STYLE: ReferenceStyle = { style: citationStyleOf(DEFAULT_STYLE_ID)!, footnotes: false };

/** "failed" is a read without a usable answer: the caller shows the default style and says so. */
export type WorkStyleRead =
  | { readonly kind: "ready"; readonly style: ReferenceStyle }
  | { readonly kind: "failed" };

export type WorkStylePort = (documentId: string) => Promise<WorkStyleRead>;

const ROUTE = "teacher.work-citation-style-second.get";
export type WorkStyleCall = ApiCall<typeof ROUTE>;

/** What a style id sent by the server is shown as; an unknown one is a failed read. */
export function styleOf(id: string): WorkStyleRead {
  if (id === FOOTNOTE_STYLE_ID) return { kind: "ready", style: { style: footnoteStyle(), footnotes: true } };
  const style = citationStyleOf(id);
  return style === null ? { kind: "failed" } : { kind: "ready", style: { style, footnotes: false } };
}

/** The port over a transport; an ended session calls `onExpired`. */
export function workStylePort(call: WorkStyleCall, onExpired: () => void): WorkStylePort {
  return async (documentId) => {
    try {
      const answer = await call(ROUTE, { params: { documentId }, query: undefined, body: undefined });
      if (answer.ok) return styleOf(answer.body.citationStyle);
      if (answer.status === 401) onExpired();
    } catch { /* A lost connection is a failed read, as every other answer without a style. */ }
    return { kind: "failed" };
  };
}
