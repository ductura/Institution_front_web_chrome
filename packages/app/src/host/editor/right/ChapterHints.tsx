"use client";

// ED-CIJELI D38 (prototype right.js vContext "Za pogledati u tekstu"): up to four notes of the chapter under the
// cursor, each a jump to its place, and "Sve napomene (N)" which opens the Pregled group.
import { Button } from "@ductura/ui";
import { memo, useMemo, useSyncExternalStore } from "react";
import type { Transaction } from "@tiptap/pm/state";

import type { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { HELP_CHANGED, readHelp, settingsKey } from "../../../../../../src/components/editor/help/preferences.ts";
import { afterTyping } from "../../../../../../src/components/editor/use-editor-read.ts";
import { chapterAt } from "../comments/chapter-scope";
import { KEY, REFRESH } from "../hints/hints-plugin";
import { findHints } from "../hints/hints-model";
import { enabledHints, readTransOk, transOkKey } from "../hints/hints-store";
import { CHAPTER_HINT_ROWS, chapterHints, chapterHintsHr as t } from "./chapter-hints-model";
import { jumpToBlock } from "./jump";
import { loadTerms } from "./pregled-model";
import { requestPregledWholeWork } from "./pregled-view";

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;

const storage = (): Storage | null => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } };

// Keep positions current independently of the four labels and total that React draws.
function chapterCard(editor: Editor | null, scope: string, workId: string) {
  let doc: Editor["state"]["doc"] | undefined;
  let chapterStart: number | undefined;
  let found: ReturnType<typeof findHints> = [];
  let targets: (number | null)[] = [];
  let view = { rows: [] as { label: string }[], count: 0 };
  let notify = () => {};
  let deadline: ReturnType<typeof setTimeout> | undefined;
  const clearDeadline = () => {
    if (deadline !== undefined) clearTimeout(deadline);
    deadline = undefined;
  };

  function read(force = false) {
    if (!editor || editor.isDestroyed) return;
    const state = editor.state;
    // The plugin owns in-memory approvals and schedules its own scan after a pause.
    const plugin = KEY.getState(state);
    if (plugin?.stale) return;
    clearDeadline();
    const chapter = chapterAt(state.doc, state.selection.from);
    if (force || doc !== state.doc) {
      // REFRESH can accept a transition in memory alone, without changing the document.
      if (plugin) found = plugin.hints;
      else {
        const help = readHelp(() => storage()?.getItem(settingsKey) ?? null);
        found = findHints(state.doc, {
          enabled: enabledHints(help), glossary: loadTerms(storage(), workId),
          transOk: readTransOk(storage(), transOkKey(scope, workId)),
        });
      }
      doc = state.doc;
    } else if (chapterStart === chapter?.from) return;
    chapterStart = chapter?.from;
    const rows = chapterHints(found, chapter);
    const visible = rows.slice(0, CHAPTER_HINT_ROWS);
    // Mapped starts survive typing, but a replacement with the same label needs a fresh click handler.
    const buttons = visible.map(({ label, hint }, i) => {
      const previous = view.rows[i];
      return previous?.label === label && hint.from === targets[i] ? previous : { label };
    });
    if (rows.length === view.count && buttons.every((button, i) => button === view.rows[i])) return;
    targets = visible.map(row => row.hint.from);
    view = { rows: buttons, count: rows.length };
    notify();
  }

  read();
  const reads = afterTyping(read);
  function refreshNow() {
    if (!editor || editor.isDestroyed) return;
    if (KEY.getState(editor.state)?.stale) {
      editor.view.dispatch(editor.state.tr.setMeta(REFRESH, true).setMeta("addToHistory", false));
    } else reads.now();
  }
  const changed = ({ transaction }: { transaction: Transaction }) => {
    if (transaction.getMeta(REFRESH)) { reads.cancel(); read(true); return; }
    if (!transaction.docChanged) return reads.otherChanged();
    // A click can precede the deferred scan. Track at most four starts, dropping deleted ones.
    targets = targets.map(pos => {
      if (pos === null) return null;
      const result = transaction.mapping.mapResult(pos, 1);
      return result.deleted ? null : result.pos;
    });
    if (editor && !KEY.getState(editor.state)?.stale) reads.textChanged();
    // A continuous stream of keys must not defer a newly relevant hint indefinitely.
    deadline ??= setTimeout(refreshNow, 1500);
  };
  const settingsChanged = () => read(true);
  return {
    snapshot: () => view,
    subscribe(update: () => void) {
      if (!editor || editor.isDestroyed || typeof editor.on !== "function") return () => {};
      notify = update;
      editor.on("transaction", changed);
      window.addEventListener(HELP_CHANGED, settingsChanged);
      read();
      return () => {
        editor.off("transaction", changed);
        window.removeEventListener(HELP_CHANGED, settingsChanged);
        reads.cancel();
        clearDeadline();
        notify = () => {};
      };
    },
    jump(index: number, rendered: { label: string }) {
      if (!editor || editor.isDestroyed) return;
      const pos = targets[index];
      refreshNow();
      if (rendered === view.rows[index] && pos != null && pos === targets[index] && !KEY.getState(editor.state)?.stale) jumpToBlock(editor, pos);
    },
  };
}

export const ChapterHints = memo(function ChapterHints({ editor, scope, workId }: { editor: Editor | null; scope: string; workId: string }) {
  const card = useMemo(() => chapterCard(editor, scope, workId), [editor, scope, workId]);
  const { rows, count } = useSyncExternalStore(card.subscribe, card.snapshot, card.snapshot);
  if (count === 0) return <p className="rail-empty">{t.none}</p>;
  return <div>
    <ul className="rail-list">
      {rows.map((row, i) => <li key={`${i}-${row.label}`}>
        <Button tone="quiet" title={t.jump} onClick={() => card.jump(i, row)}>{row.label}</Button>
      </li>)}
    </ul>
    <Button tone="quiet" onClick={() => requestPanel("review")}>{t.all(count)}</Button>
    <Button tone="quiet" data-whole-work-link="" onClick={() => { requestPregledWholeWork(); requestPanel("review"); }}>{t.wholeWork}</Button>
  </div>;
});
