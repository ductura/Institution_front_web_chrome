"use client";

import type { Editor } from "@tiptap/core";
import { useCallback, useSyncExternalStore, type ReactNode } from "react";

import { editorPanelLayoutsHr as t } from "../../../lib/i18n/messages.hr";

import sheet from "../EditorPage.module.css";
import { readCover } from "../pages/read-cover";
import manuscript from "./StudentManuscript.module.css";
import "../experience/work-experience.css";

export type StudentByline = {
  kind?: string | null;
  author?: string | null;
  institution?: string | null;
  course?: string | null;
};

/** `titleField`: the title as a field, where the person names the work on the sheet itself (a skica).
 * The same cover before and after Start. A fragment keeps the direct h1 used by PagedSheet. */
export function StudentMasthead({ title, titleField, kind, author, institution, course, editor }: StudentByline & { title: string; titleField?: ReactNode; editor?: Editor | null }) {
  return <>
    <div className={manuscript.mast}>
      <span className={manuscript.kind}>{kind?.trim() || t.groups.work}</span>
    </div>
    <h1 className={sheet.title} data-work-title aria-label={titleField ? title : undefined}>{titleField ?? title}</h1>
    <div className={manuscript.byline}>
      {author && <span>{author}</span>}
      {institution && <span>{institution}</span>}
      {!author && course && <span>{course}</span>}
      {editor && <CoverDetails editor={editor} />}
    </div>
  </>;
}

/** The document attribute stays the same while typing. A coverSet (or undo) updates this line only. */
function CoverDetails({ editor }: { editor: Editor }) {
  const subscribe = useCallback((changed: () => void) => {
    editor.on("transaction", changed);
    return () => { editor.off("transaction", changed); };
  }, [editor]);
  const cover = useSyncExternalStore(subscribe, () => editor.isDestroyed ? null : readCover(editor), () => null);
  if (!cover) return null;
  const details = [cover.study, cover.date].filter(Boolean).join(", ");
  return <>
    {cover.place && <span data-work-place="">{cover.place}</span>}
    {details && <div data-work-cover="" className={manuscript.details}>{details}</div>}
  </>;
}
