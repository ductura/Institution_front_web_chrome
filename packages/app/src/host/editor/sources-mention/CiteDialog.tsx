"use client";

// STUD-6 (package `citation()`, "Umetni navod"): "Umetni › Navod", the hint's "Umetni navod" and the selection
// bubble ask for a citation through requestCiteAtCaret. Here that request opens one dialog (search among the
// sources, then page and "cit. prema", then "Umetni") instead of the list at the caret. What it does is the
// list's own: insertCitation at the caret, and the recent sources kept per work. "@" in the text is unchanged.
import type { Editor } from "@tiptap/core";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { citationRange, insertCitation } from "@/components/editor/citations/citation-document";
import { CITE_REQUEST } from "@/components/editor/triggers/TriggerPopover";
import type { Source } from "@/components/editor/triggers/items";
import { CiteWindow, type CiteChoice } from "./CiteWindow";
import { openImportSources } from "./new-source-request";

type Open = { readonly editor: Editor; readonly range: NonNullable<ReturnType<typeof citationRange>> };

export function CiteDialog({ editor, sources, recent, writable, onInserted, onNewSource }: {
  readonly editor: Editor | null;
  /** The work's sources, the recently cited first. */
  readonly sources: readonly Source[];
  /** Ids of the recently cited sources, newest first. */
  readonly recent: readonly string[];
  readonly writable: boolean;
  readonly onInserted: (sourceId: string) => void;
  readonly onNewSource: () => void;
}) {
  const [open, setOpen] = useState<Open | null>(null);

  useEffect(() => {
    if (!editor || !writable) return;
    // Before the list at the caret sees the request (capture on window), so only this dialog takes it.
    const take = (event: Event) => {
      if ((event as CustomEvent<unknown>).detail !== editor || editor.isDestroyed || !editor.isEditable) return;
      const range = citationRange(editor.state);
      if (!range) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen({ editor, range });
    };
    window.addEventListener(CITE_REQUEST, take, true);
    return () => window.removeEventListener(CITE_REQUEST, take, true);
  }, [editor, writable]);

  if (!open || typeof document === "undefined") return null;
  const items: CiteChoice[] = sources.map((s) => ({ id: s.id, label: s.label, description: s.title, search: s.search }));
  const recentItems = recent.flatMap((id) => items.find((item) => item.id === id) ?? []).slice(0, 5);
  const { editor: e, range } = open;
  const close = () => setOpen(null);

  // Under <body> (not in the sheet), as the quick source dialog: the dialog follows the shell theme.
  return createPortal(
    <CiteWindow editor={e} range={range} sources={items} recent={recentItems}
      onClose={() => { close(); e.commands.focus(); }}
      onNewSource={() => { close(); onNewSource(); }}
      onImport={() => { close(); openImportSources(); }}
      onInsert={(source, page, via, purpose, locatorKind) => {
        if (e.isDestroyed || !e.isEditable) return false;
        const tr = insertCitation(e.state, range, source.id, page, via, false, purpose, locatorKind);
        if (!tr) return false;
        e.view.dispatch(tr);
        onInserted(source.id);
        close();
        e.commands.focus();
        return true;
      }} />,
    document.body,
  );
}
