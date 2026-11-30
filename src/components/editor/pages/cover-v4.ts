/**
 * F4-PM1-R12B: the cover a v4 work keeps (contract v4 §7) and the one way it
 * is changed. The cover is an attribute of the document node; setting it is a
 * `docAttr` step, which the capture writes as the format's `coverSet` step
 * (contract v4 §9, point 7) and the evidence path sends like any other change.
 * A v1 or v3 sheet has no cover attribute, so nothing is ever set there.
 *
 * The document keeps only the study, the place and the date. The student's and
 * the mentor's names, the title and the kind of work come from the sign-in and
 * the assignment, never from the document.
 */
import type { Editor } from "@tiptap/core";

import { validateCover, type CoverV4, type ValidationError } from "@/domain/document";

import { DEFAULT_COVER_FIELDS, type CoverFields } from "./cover";

export type CoverDraft = Pick<CoverFields, "study" | "place" | "date">;

const KEPT = ["study", "place", "date"] as const;

/**
 * The cover a draft makes: each field trimmed and left out when empty; a draft
 * with nothing in it is no cover (`null`). A field the format refuses (too
 * long, a control character) refuses the whole draft: nothing is set.
 */
export function coverV4Of(draft: CoverDraft): { ok: true; cover: CoverV4 | null } | { ok: false } {
  const raw: Record<string, string> = {};
  for (const key of KEPT) {
    const value = draft[key].trim();
    if (value !== "") raw[key] = value;
  }
  if (Object.keys(raw).length === 0) return { ok: true, cover: null };
  const errors: ValidationError[] = [];
  const cover = validateCover(raw, "$.cover", errors);
  return cover && errors.length === 0 ? { ok: true, cover } : { ok: false };
}

/** True when the sheet's document node carries a cover, which only the v4 schema has. */
export function sheetHasCover(editor: Pick<Editor, "schema">): boolean {
  const attrs = editor.schema.topNodeType.spec.attrs;
  return attrs !== undefined && Object.hasOwn(attrs, "cover");
}

/** The cover on the sheet, or null: none set, or a sheet without a cover. */
export function readCover(editor: Pick<Editor, "schema" | "state">): CoverV4 | null {
  if (!sheetHasCover(editor)) return null;
  const cover = editor.state.doc.attrs.cover as CoverV4 | null | undefined;
  return cover ?? null;
}

/** The dialog's fields for a kept cover; what it does not keep starts from the general values. */
export function coverDraftOf(cover: CoverV4 | null): CoverFields {
  return {
    ...DEFAULT_COVER_FIELDS,
    ...(cover?.study !== undefined ? { study: cover.study } : {}),
    ...(cover?.place !== undefined ? { place: cover.place } : {}),
    ...(cover?.date !== undefined ? { date: cover.date } : {}),
  };
}

export type CoverApply = "set" | "unchanged" | "invalid" | "unavailable";

/**
 * Sets the draft as the sheet's cover in one transaction. Refused without a
 * cover attribute (a v1 or v3 sheet) or while the sheet cannot be edited
 * (submitted, signed out); a draft equal to the kept cover sets nothing.
 */
export function applyCover(editor: Editor, draft: CoverDraft): CoverApply {
  if (!sheetHasCover(editor) || !editor.isEditable) return "unavailable";
  const next = coverV4Of(draft);
  if (!next.ok) return "invalid";
  if (JSON.stringify(sorted(readCover(editor))) === JSON.stringify(sorted(next.cover))) return "unchanged";
  editor.view.dispatch(editor.state.tr.setDocAttribute("cover", next.cover));
  return "set";
}

function sorted(cover: CoverV4 | null): CoverV4 | null {
  if (cover === null) return null;
  return Object.fromEntries(KEPT.filter((key) => cover[key] !== undefined).map((key) => [key, cover[key]])) as CoverV4;
}
