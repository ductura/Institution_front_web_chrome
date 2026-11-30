"use client";

/**
 * F4-PM1-R12B: CoverCard bound to the live sheet, mounted in EditorPageWork's
 * work panel inside the document provider. It reads the cover from the sheet
 * and sets what CoverDialog saves through `applyCover` (a `coverSet` step on a
 * v4 work). Kept out of CoverCard.tsx so the catalogue renders the card without
 * the editor; written without JSX so it is no screen of its own.
 */
import { createElement, Fragment, useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";

import { CoverCard, coverCardState } from "./CoverCard";
import { CoverDialog } from "./CoverDialog";
import { applyCover, coverDraftOf, readCover, sheetHasCover } from "./cover-v4";

export type CoverCardMountProps = {
  editor: Editor | null;
  /** The server-confirmed schema version of the work (`openWork`). */
  schemaVersion?: number;
  /** A submitted work or a signed-out sheet. */
  readOnly: boolean;
  /** The faculty profile's cover rules; none shows the general-layout note. */
  rules?: readonly string[];
};

export function CoverCardMount({ editor, schemaVersion, readOnly, rules = [] }: CoverCardMountProps) {
  const [open, setOpen] = useState(false);
  const read = useEditorState({
    editor,
    selector: ({ editor: e }) => e ? { cover: readCover(e), hasCover: sheetHasCover(e), editable: e.isEditable } : null,
    equalityFn: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });
  const state = coverCardState({ schemaVersion, sheet: read ?? null, readOnly });
  const cover = read?.cover ?? null;
  return createElement(Fragment, null,
    createElement(CoverCard, { state, cover, onEdit: () => setOpen(true) }),
    open && editor && state === "open" ? createElement(CoverDialog, {
      value: coverDraftOf(cover),
      rules,
      onApply: (draft) => { const done = applyCover(editor, draft); return done === "set" || done === "unchanged"; },
      onClose: () => setOpen(false),
    }) : null);
}
