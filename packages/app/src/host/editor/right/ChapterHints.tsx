"use client";

// ED-CIJELI D38 (prototype right.js vContext "Za pogledati u tekstu"): up to four notes of the chapter under the
// cursor, each a jump to its place, and "Sve napomene (N)" which opens the Pregled group.
import { Button } from "@ductura/ui";
import { useEffect, useMemo, useState } from "react";

import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { HELP_CHANGED, readHelp, settingsKey } from "../../../../../../src/components/editor/help/preferences.ts";
import { useChapterScope } from "../comments/chapter-scope";
import { findHints } from "../hints/hints-model";
import { enabledHints, readTransOk, transOkKey } from "../hints/hints-store";
import { CHAPTER_HINT_ROWS, chapterHints, chapterHintsHr as t } from "./chapter-hints-model";
import { jumpToBlock } from "./jump";
import { loadTerms } from "./pregled-model";
import { requestPregledWholeWork } from "./pregled-view";

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;

const storage = (): Storage | null => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } };

export function ChapterHints({ editor, scope, workId }: { editor: Editor | null; scope: string; workId: string }) {
  const chapter = useChapterScope(editor);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!editor || editor.isDestroyed || typeof editor.on !== "function") return;
    const bump = () => setTick((n) => n + 1);
    editor.on("update", bump);
    window.addEventListener(HELP_CHANGED, bump);
    return () => { editor.off("update", bump); window.removeEventListener(HELP_CHANGED, bump); };
  }, [editor]);
  const rows = useMemo(() => {
    if (!editor || editor.isDestroyed) return [];
    const help = readHelp(() => storage()?.getItem(settingsKey) ?? null);
    const found = findHints(editor.state.doc, { enabled: enabledHints(help), glossary: loadTerms(storage(), workId), transOk: readTransOk(storage(), transOkKey(scope, workId)) });
    return chapterHints(found, chapter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, chapter, tick, scope, workId]);

  if (rows.length === 0) return <p className="rail-empty">{t.none}</p>;
  return <div>
    <ul className="rail-list">
      {rows.slice(0, CHAPTER_HINT_ROWS).map(({ hint, label }) => <li key={`${hint.kind}-${hint.from}`}>
        <Button tone="quiet" title={t.jump} onClick={() => { if (editor) jumpToBlock(editor, hint.from); }}>{label}</Button>
      </li>)}
    </ul>
    <Button tone="quiet" onClick={() => requestPanel("review")}>{t.all(rows.length)}</Button>
    <Button tone="quiet" data-whole-work-link="" onClick={() => { requestPregledWholeWork(); requestPanel("review"); }}>{t.wholeWork}</Button>
  </div>;
}
