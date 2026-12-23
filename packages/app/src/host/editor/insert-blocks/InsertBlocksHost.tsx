"use client";

// ED-CIJELI (features.js insPrikaz, insVar; more2.js m2Pb; rich.js rHl): Umetni > Tablica, Prijelom stranice, Inačica
// odlomka, and the toolbar's Marker menu. Every item is on only in a v4 work that can be written in; otherwise it stays
// in the menu, grey, with the reason. Nothing here stores anything: the document goes through the work's own save.
import type { Editor } from "@tiptap/core";
import { Button, Dialog } from "@ductura/ui";
import { useCallback, useState, type ReactNode } from "react";

import { MarkerPalette } from "../../../../../../src/components/editor/addons/MarkerPalette.tsx";
import { useEscLayer } from "../../../../../../src/components/editor/esc-layers.ts";
import { TableDialog, type TableValue } from "./TableDialog.tsx";
import { nearbyBreak, removeManualBreak, type ManualBreak, blocksAvailability, DEFAULT_TABLE, insertPageBreakAfter, insertTable, insertVariant, markerAvailable, paintMarker, selectedTable } from "./insert-blocks-model.ts";
import { insertBlocksHr as t } from "./messages.hr.ts";

export type InsertBlockItem = { id: string; label: string; disabled: boolean; hint?: string };

export type InsertBlocksApi = {
  /** The three Umetni items, in the prototype's wording. */
  items: InsertBlockItem[];
  /** Runs an item by id; false when the id is not one of these. */
  run: (id: string) => boolean;
  /** The table dialog, when open. */
  dialog: ReactNode;
  /** The Marker button with its palette; null in a work without the mark. */
  marker: ReactNode;
};

export function useInsertBlocks(editor: Editor | null, schemaVersion: number | undefined, toast: (text: string) => void): InsertBlocksApi {
  const availability = blocksAvailability(editor, schemaVersion);
  const [table, setTable] = useState<{ initial: TableValue; editing: boolean } | null>(null);
  const [page, setPage] = useState<(ManualBreak & { selection: Editor["state"]["selection"] }) | null>(null);
  const [markerOpen, setMarkerOpen] = useState(false);
  useEscLayer(markerOpen && markerAvailable(editor, schemaVersion), () => setMarkerOpen(false));
  const off = availability.enabled ? {} : { disabled: true, hint: availability.reason };
  const editingTable = availability.enabled && selectedTable(editor) !== null;

  const items: InsertBlockItem[] = [
    { id: "table", label: editingTable ? t.tableEdit : t.table, disabled: false, ...off },
    { id: "pageBreak", label: t.pageBreak, disabled: false, ...off },
    { id: "variant", label: t.variant, disabled: false, ...off },
  ];

  const run = useCallback((id: string) => {
    if (id !== "table" && id !== "pageBreak" && id !== "variant") return false;
    if (!editor || editor.isDestroyed || !blocksAvailability(editor, schemaVersion).enabled) return true;
    if (id === "table") {
      const own = selectedTable(editor);
      setTable(own
        ? { editing: true, initial: { rows: own.rows as string[][], header: !!own.header, stripes: !!own.stripes, landscape: !!own.landscape,
          ...(own.headerFill ? { headerFill: own.headerFill as string } : {}), ...(own.cellFills ? { cellFills: own.cellFills as never } : {}),
          ...(own.merges ? { merges: own.merges as never } : {}), ...(own.title ? { title: own.title as string } : {}), ...(own.source ? { source: own.source as string } : {}) } }
        : { editing: false, initial: { ...structuredClone(DEFAULT_TABLE), header: true, stripes: false, landscape: false } as TableValue });
    } else if (id === "pageBreak") {
      const target = nearbyBreak(editor);
      if (target) setPage({ ...target, selection: editor.state.selection });
      else if (insertPageBreakAfter(editor)) toast(t.pageBreakDone);
    } else if (insertVariant(editor)) toast(t.variantDone);
    else toast(t.variantNeedsText);
    return true;
  }, [editor, schemaVersion, toast]);

  const apply = (value: TableValue): boolean => {
    if (!editor || editor.isDestroyed || !table) return false;
    const done = table.editing ? editor.chain().focus().updateBlockAtom({ ...value, headerFill: value.headerFill ?? null, cellFills: value.cellFills ?? null, merges: value.merges ?? null }).run() : insertTable(editor, value);
    if (done) setTable(null);
    return done;
  };
  const finishBreak = (remove: boolean) => {
    setPage(null);
    if (!page || !editor || !blocksAvailability(editor, schemaVersion).enabled ||
        page.doc !== editor.state.doc || !page.selection.eq(editor.state.selection)) {
      toast(t.breakChanged);
      return;
    }
    const done = remove ? removeManualBreak(editor, page) : insertPageBreakAfter(editor, page);
    toast(done ? (remove ? t.breakRemoved : t.pageBreakDone) : t.breakChanged);
  };
  const dialog = page ? (
    <Dialog open sheet title={t.pageBreak} onClose={() => setPage(null)} actions={<>
      <Button tone="quiet" onClick={() => setPage(null)}>{t.cancel}</Button>
      <Button tone="quiet" onClick={() => finishBreak(false)}>{t.breakAdd}</Button>
      <Button onClick={() => finishBreak(true)}>{t.breakRemove}</Button>
    </>}>
      <p>{page.at === page.selection.from ? t.breakSelected : page.at < page.selection.from ? t.breakBefore : t.breakAfter}</p>
    </Dialog>
  ) : table ? <TableDialog initial={table.initial} editing={table.editing} onApply={apply} onClose={() => setTable(null)} /> : null;

  const can = markerAvailable(editor, schemaVersion);
  const pick = (value: string | null) => {
    if (!editor || editor.isDestroyed) return;
    if (!paintMarker(editor, value)) toast(t.markerNeedsSelection);
    setMarkerOpen(false);
  };
  const current = can && editor ? (editor.getAttributes("highlight").color as string | undefined) ?? null : null;
  const marker = editor && !editor.isDestroyed && editor.schema.marks["highlight"] !== undefined ? (
    <span style={{ position: "relative", display: "inline-block" }} data-marker-host="">
      <Button tone="quiet" data-tool="marker" aria-haspopup="true" aria-expanded={markerOpen} title={can ? t.markerTip : t.markerUnavailable} disabled={!can}
        onMouseDown={(e) => e.preventDefault()} onClick={() => setMarkerOpen((v) => !v)}>{t.marker}</Button>
      {markerOpen && can && (
        <div data-marker-pop="" style={{ top: "calc(100% + 6px)", position: "absolute", left: 0, width: 260, zIndex: 20, padding: 8, background: "var(--surface-raised, #fff)", border: "1px solid var(--border, #999)", borderRadius: 6 }}>
          <MarkerPalette current={current} onPick={pick} onRemove={() => pick(null)} />
        </div>
      )}
    </span>
  ) : null;

  return { items, run, dialog, marker };
}
