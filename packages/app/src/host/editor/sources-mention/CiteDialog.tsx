"use client";

// STUD-6 (package `citation()`, "Umetni navod"): "Umetni › Navod", the hint's "Umetni navod" and the selection
// bubble ask for a citation through requestCiteAtCaret. Here that request opens one dialog (search among the
// sources, then page and "cit. prema", then "Umetni") instead of the list at the caret. What it does is the
// list's own: insertCitation at the caret, and the recent sources kept per work. "@" in the text is unchanged.
import { Dialog } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { CitationForm, type CitationSource } from "@/components/editor/citations/CitationPopover";
import { citationRange, insertCitation } from "@/components/editor/citations/citation-document";
import { citationMessagesHr as t } from "@/components/editor/citations/messages.hr";
import { CITE_REQUEST } from "@/components/editor/triggers/TriggerPopover";
import type { Source } from "@/components/editor/triggers/items";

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

  if (typeof document === "undefined") return null;
  const items: CitationSource[] = sources.map((s) => ({ id: s.id, label: s.label, description: s.title }));
  const recentItems = recent.flatMap((id) => items.find((item) => item.id === id) ?? []).slice(0, 5);
  const close = () => setOpen(null);
  const viaSupported = Boolean(open && open.editor.schema.nodes.citation?.spec.attrs && "via" in open.editor.schema.nodes.citation.spec.attrs);

  // Under <body> (not in the sheet), as the quick source dialog: the dialog follows the shell theme.
  return createPortal(
    <Dialog open={open !== null} sheet title={t.insert} onClose={close}>
      {open && <CitationForm viaSupported={viaSupported} sources={items} recent={recentItems}
        onNewSource={() => { close(); onNewSource(); }}
        onCancel={() => { const e = open.editor; close(); e.commands.focus(); }}
        onInsert={(source, page, via) => {
          const { editor: e, range } = open;
          if (e.isDestroyed || !e.isEditable) return false;
          const tr = insertCitation(e.state, range, source.id, page, via);
          if (!tr) return false;
          e.view.dispatch(tr);
          onInserted(source.id);
          close();
          e.commands.focus();
          return true;
        }} />}
    </Dialog>,
    document.body,
  );
}
