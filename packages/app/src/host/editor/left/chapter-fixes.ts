"use client";

// Prototype rail.js `chInfo` ("Popravi"): the notes the text shows for the chapter of the sheet, the same ones the right
// panel's "Za pogledati u tekstu" lists. Read only while the sheet is open; a transition marked "u redu" in the right panel
// is not known here (that mark is kept under the person's session scope), so such a hint may still be listed.
import type { Editor } from "@tiptap/core";
import { useEffect, useRef, useState } from "react";

import { HELP_CHANGED, readHelp, settingsKey } from "../../../../../../src/components/editor/help/preferences.ts";
import { chapterAt } from "../comments/chapter-scope";
import { findHints } from "../hints/hints-model";
import { enabledHints } from "../hints/hints-store";
import { chapterHints } from "../right/chapter-hints-model";
import { loadTerms } from "../right/pregled-model";

export type ChapterFix = { readonly label: string; readonly count: number };

const storage = (): Storage | null => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } };
const NONE: readonly ChapterFix[] = [];

/** The note kinds of the chapter holding the heading at `pos`, each with how many there are, in text order of first appearance. */
export function useChapterFixes(editor: Editor | null, workId: string, pos: number | null, active: boolean): readonly ChapterFix[] {
  const [fixes, setFixes] = useState<readonly ChapterFix[]>(NONE);
  // What was last handed to React: an effect that runs again with the same notes must not set the state again.
  const last = useRef("[]");
  const keep = (next: readonly ChapterFix[]) => { const key = JSON.stringify(next); if (key === last.current) return; last.current = key; setFixes(next.length === 0 ? NONE : next); };
  useEffect(() => {
    if (!active || pos === null || editor === null || editor.isDestroyed) { keep(NONE); return; }
    const ed: Editor = editor;
    const run = () => {
      if (ed.isDestroyed) return;
      let next: readonly ChapterFix[] = NONE;
      try { // the notes are a courtesy: a document they cannot read leaves the sheet without them rather than breaking it
        const help = readHelp(() => storage()?.getItem(settingsKey) ?? null);
        const found = findHints(ed.state.doc, { enabled: enabledHints(help), glossary: loadTerms(storage(), workId) });
        const counts = new Map<string, number>();
        for (const { label } of chapterHints(found, chapterAt(ed.state.doc, pos))) counts.set(label, (counts.get(label) ?? 0) + 1);
        next = [...counts].map(([label, count]) => ({ label, count }));
      } catch { next = NONE; }
      keep(next);
    };
    run();
    if (typeof ed.on !== "function") return;
    ed.on("update", run);
    window.addEventListener(HELP_CHANGED, run);
    return () => { ed.off("update", run); window.removeEventListener(HELP_CHANGED, run); };
  }, [editor, workId, pos, active]);
  return fixes;
}
