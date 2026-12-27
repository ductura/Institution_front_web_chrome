"use client";

import { Button } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { useLayoutEffect, useRef, useState } from "react";
import { FIRST_SIZE, TableGrid, type TableSize } from "@/components/editor/commands/tool-forms";
import { useEscLayer } from "@/components/editor/esc-layers";
import { BelowBar } from "@/components/editor/layout-prefs/below-bar";
import { selectionInUse } from "../text-focus";
import { tableHr as t } from "./messages.hr";
import { tableBeforeCaret } from "./table-commands";

export type TableOrigin = { editor: Editor; state: Editor["state"] };

export function quickTableOrigin(editor: Editor | null): TableOrigin | null {
  if (!editor || editor.isDestroyed || !editor.isEditable || !selectionInUse(editor)) return null;
  const { state } = editor;
  const { selection } = state;
  return selection instanceof TextSelection && selection.empty && selection.$from.depth === 1 && !selection.$from.parent.type.spec.code
    ? { editor, state } : null;
}

// A changed document, another field or another caret cancels the offer. Never restore an old selection.
function stillHere(editor: Editor | null, origin: TableOrigin) {
  const now = quickTableOrigin(editor);
  return now && now.editor === origin.editor && now.state.doc === origin.state.doc && now.state.selection.eq(origin.state.selection);
}

export function QuickTableGrid({ origin, editor, enabled, insert, onClose }: {
  origin: TableOrigin; editor: Editor | null; enabled: boolean;
  insert: (rows: number, columns: number) => boolean; onClose: () => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const inserting = useRef(false);
  const [size, setSize] = useState(FIRST_SIZE);
  const [refused, setRefused] = useState(false);
  const cancel = () => {
    onClose();
    if (enabled && stillHere(editor, origin)) origin.editor.view.focus();
  };
  useEscLayer(true, cancel, { returnTo: false });

  useLayoutEffect(() => {
    if (!editor || !enabled || !stillHere(editor, origin)) { onClose(); return; }
    const check = () => { if (!stillHere(editor, origin)) onClose(); };
    editor.on("transaction", check);
    grid.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus({ preventScroll: true });
    return () => { editor.off("transaction", check); };
  }, [editor, origin, enabled, onClose]);

  const pick = ({ rows, columns }: TableSize) => {
    if (!editor || !enabled || !stillHere(editor, origin)) { onClose(); return; }
    if (inserting.current) return;
    inserting.current = true;
    const ran = insert(rows, columns);
    if (editor.isDestroyed) { onClose(); return; }
    // A transaction filter can refuse a command even when run() returns true.
    // The chain's focus() still runs on the next frame. Keep the picker open
    // through that focus transfer, but respect a user who moved elsewhere.
    if (!ran || editor.state.doc.eq(origin.state.doc)) {
      setRefused(true);
      requestAnimationFrame(() => {
        inserting.current = false;
        if (grid.current && stillHere(editor, origin) && document.activeElement === editor.view.dom) {
          grid.current.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus({ preventScroll: true });
        }
      });
      return;
    }
    onClose();
    const drawn = tableBeforeCaret(editor);
    requestAnimationFrame(() => {
      if (!editor.isDestroyed && editor.isEditable && drawn?.isConnected && editor.view.hasFocus() && tableBeforeCaret(editor) === drawn) {
        drawn.querySelector<HTMLElement>("[data-row]")?.focus();
      }
    });
  };

  return (
    <BelowBar>
      <div ref={grid} role="group" aria-label={t.quick} data-quick-table=""
        onMouseDown={event => { if (event.button === 0) event.preventDefault(); }}
        onBlur={event => {
          if (inserting.current && editor && !editor.isDestroyed && event.relatedTarget === editor.view.dom) return;
          if (!event.currentTarget.contains(event.relatedTarget)) onClose();
        }}
        style={{ background: "var(--chrome)", color: "var(--ink)", padding: 8 }}>
        <div style={{ maxWidth: 384, marginInline: "auto" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span role="status">{t.insertSize(size.rows, size.columns)}</span>
            <Button tone="quiet" onClick={cancel}>{t.cancel}</Button>
          </div>
          <TableGrid size={size} onSize={setSize} onPick={pick} />
          {refused && <p role="alert">{t.refused}</p>}
        </div>
      </div>
    </BelowBar>
  );
}
