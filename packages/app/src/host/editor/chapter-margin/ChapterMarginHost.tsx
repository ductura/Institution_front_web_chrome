"use client";

// ED-LIST-ZAGLAVLJE: mounts the margin numbers on the sheet's editor; draws nothing itself.
import { useEffect } from "react";
import type { Editor } from "@tiptap/core";

import { CHAPTER_MARGIN_KEY, chapterMarginPlugin } from "./chapter-margin";

export function ChapterMarginHost({ editor }: { editor: Pick<Editor, "registerPlugin" | "unregisterPlugin" | "isDestroyed"> | null }) {
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.registerPlugin(chapterMarginPlugin());
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(CHAPTER_MARGIN_KEY); };
  }, [editor]);
  return null;
}
