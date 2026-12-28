// PG-2 (WEB-NF5-KARTA): the marked text of one work. Two reads from the contract extract, through createApi, which
// also holds each answer to the generated schema:
//   work.origin-segments.get { documentId }            -> 200 { revision, segments: [{ blockId, start, end, kind, segmentRef, note? }] }
//   work.version.get         { documentId, revision }  -> 200 { revision, document } (the revision of those ranges)
// The ranges are read first, so the text shown is always the revision they belong to. The student and every reader
// of the work get the same answer (origin-segments-v1); nothing is written.
// PODRIJETLO-TEKST-KOLEGIJ: work.version.get lets only the owner and the mentor read; a course teacher gets 404
// there. Then the text comes from the teacher route, which reads only submitted revisions,
// the live one and the earlier ones (ARH-E3):
//   teacher.work.submission-version.get { documentId, revision } -> 200 { revision, current, round, document },
//   404 for any other
// The marks are placed only when the revision of the ranges was submitted; when it was not, the ranges
// describe a draft the teacher may not read, so no text is drawn with them and the reader says why ("notSubmitted":
// the recorded marks are not for a submitted version).
import { createApi, type ApiOptions } from "@/client/api";
import { inBlockText } from "@/client/origin-segments";

import { placeRanges, textBlocksOfDocument, type MarkedText, type OriginRange } from "./marked-text";

/**
 * A range as the text marks it: `pasted_unknown` with `unknownInput: true` is text the editor took in without a
 * source it could confirm, named apart (`unknown_input`); every other range keeps its kind.
 */
export function markKindOf(range: Omit<OriginRange, "kind"> & { readonly kind: OriginRange["kind"]; readonly unknownInput?: boolean }): OriginRange {
  const { blockId, start, end, kind, segmentRef } = range;
  return { blockId, start, end, segmentRef, kind: kind === "pasted_unknown" && range.unknownInput === true ? "unknown_input" : kind };
}

export type TextRead =
  | { readonly kind: "text"; readonly text: MarkedText }
  | { readonly kind: "noRanges" }
  | { readonly kind: "notSubmitted" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "notFound" }
  | { readonly kind: "unavailable" };

export type TextState = TextRead | { readonly kind: "loading" };

export type TextCall = (documentId: string) => Promise<TextRead>;

const failed = (status: number): TextRead =>
  status === 401 ? { kind: "signedOut" } : status === 404 ? { kind: "notFound" } : { kind: "unavailable" };

export function markedTextReader(options?: ApiOptions): TextCall {
  return async (documentId) => {
    if (documentId.length === 0) return { kind: "notFound" };
    const call = createApi(options);
    try {
      const ranges = await call("work.origin-segments.get", { params: { documentId }, query: {}, body: undefined });
      if (!ranges.ok) return failed(ranges.status);
      const { revision } = ranges.body;
      // ED-POB-37: the map draws the text of the blocks alone, so a range of a note has no place in it.
      const segments = ranges.body.segments.filter(inBlockText);
      if (revision === null || revision < 1 || segments.length === 0) return { kind: "noRanges" };
      const params = { documentId, revision: String(revision) };
      const version = await call("work.version.get", { params, query: {}, body: undefined });
      let document: string;
      if (version.ok) {
        if (!("document" in version.body) || version.body.revision !== revision) return { kind: "unavailable" };
        document = version.body.document;
      } else {
        if (version.status !== 404) return failed(version.status);
        const submitted = await call("teacher.work.submission-version.get", { params, query: undefined, body: undefined });
        if (!submitted.ok) return submitted.status === 404 ? { kind: "notSubmitted" } : failed(submitted.status);
        if (submitted.body.revision !== revision) return { kind: "notSubmitted" };
        document = submitted.body.document;
      }
      const blocks = textBlocksOfDocument(JSON.parse(document));
      if (blocks === null) return { kind: "unavailable" };
      return { kind: "text", text: placeRanges(revision, blocks, segments.map(markKindOf)) };
    } catch {
      return { kind: "unavailable" };
    }
  };
}

export const readMarkedText: TextCall = (documentId) => markedTextReader()(documentId);
