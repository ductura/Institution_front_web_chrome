"use client";

// ED-91: the right-click menu in the text (prototype more2.js `ctxMenu`, model WEB-2131). A right click outside
// the selection first moves the caret there; then the menu offers what fits the place: with selected text
// Komentar, Navod iza označenog, Podebljano, Kurziv, U blok-citat, U fusnotu, Odloži, Izreži and the clipboard;
// at the caret Za provjeru and Navod, under what the place itself takes (NAR-5: a chapter or subchapter heading,
// a block quote, a list item); on a picture, a formula or a footnote what can be done with it (NAR-5). Shift + right click and a work that cannot be written in keep the
// browser's own menu. ED-KRUG-01: a right click of the mouse in the text opens the ring of tools instead, where one stands. Shift+F10 and the menu key open it at the caret.
import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useState, type RefObject } from "react";

import { ContextMenu, type MenuEntry } from "@ductura/ui";
import { useEscLayer } from "@/components/editor/esc-layers";
import { BelowBar } from "@/components/editor/layout-prefs/below-bar";

import { contextButton, type CursorPlace, type ContextAction } from "../toolbar/context-button";
import { contextObject } from "../toolbar/context-object";
import type { OpenRingAt } from "../ring/EditorRing";
import { useToolbarActionRequest } from "../toolbar/palette-request";
import { onMac } from "../../../../../../src/components/editor/commands/shortcuts";
import { textMenuEntries } from "../toolbar/context-menu-model";
import { runContextAction } from "../toolbar/StudentToolbar";
import { supportsImages } from "../image/image-view";
import { tableHr } from "../table/messages.hr";
import { convertHr } from "../convert/messages.hr";
import type { ChartKind } from "../table/table-chart";
import { tableAtMenu, useTableChart } from "../table/useTableChart";
import { selectionBubbleHr as t } from "./messages.hr";
import { IndexTermDialog } from "./IndexTermDialog";
import { useCommitFix } from "../fix-checkpoint/use-commit-fix";
import { useStudentToast } from "../../student/toast/StudentToasts";
import { lektaEntries, runLektaEntry } from "./lekta-block";
import { captionEntry, cellAtMenu, cellEntries, objectEntries, runBlockAction, type MenuCell } from "./block-menu";
import { placeAboveDock } from "./menu-above-dock";
import { trackTextFocus } from "../text-focus";
import { objectAtMenu, opensObject, removeObject, type MenuObject } from "./object-at-menu";
import { requestedAction, SELECTION_ACTION_EVENT } from "./selection-action-event";
import { selectionFacts, useSelectionActions } from "./selection-actions";

type Open = Pick<Editor["state"], "doc" | "selection"> & { readonly at: { x: number; y: number }; readonly entries: readonly MenuEntry[]; readonly tableId: string | null; readonly object: MenuObject | null; readonly cell: MenuCell | null; readonly pos: number };
type Props = { editor: Editor; workId: string; version: number | undefined; openRing?: RefObject<OpenRingAt | null> };

/** The place of the table the menu was opened on; null when it is gone. */
function tablePos(editor: Editor, id: string | null | undefined): number | null {
  let found: number | null = null;
  if (id) editor.state.doc.forEach((node, pos) => { if (node.type.name === "table" && node.attrs.nodeId === id) found = pos; });
  return found;
}

const PLACE = "place:";

/** NAR-5: what the toolbar's context button offers at the caret, without what it already is and what needs a dialog. */
function placeEntries(editor: Editor): MenuEntry[] {
  const { empty, $from } = editor.state.selection;
  if (!empty) return [];
  const { name } = $from.parent.type;
  const place: CursorPlace = name === "heading" ? { kind: "heading", level: $from.parent.attrs.level as 1 | 2 | 3 }
    : name === "quote" ? { kind: "quote" } : name === "bulletItem" ? { kind: "list" } : { kind: "text" };
  const model = contextButton(place, true);
  if (!model) return [];
  return [{ kind: "heading", label: model.label }, ...model.items
    .filter((entry) => !entry.checked && entry.id !== "heading.xref")
    .map((entry): MenuEntry => ({ kind: "item", id: PLACE + entry.id, label: entry.label, hint: entry.hint }))];
}

const withPlace = (editor: Editor, entries: MenuEntry[] | null) => entries && [...placeEntries(editor), ...entries];

const withLekta = (editor: Editor, pos: number, entries: MenuEntry[] | null) => entries && [...lektaEntries(editor, pos), ...entries];

export function TextMenu({ editor, workId, version, openRing }: Props) {
  const [open, setOpen] = useState<Open | null>(null);
  const [indexing, setIndexing] = useState<{ from: number; to: number } | null>(null);
  const commit = useCommitFix(editor);
  const toast = useStudentToast();
  const run = useSelectionActions(editor, workId, version);
  const makeChart = useTableChart(editor, workId, version);
  const chartsAvailable = workId !== "" && supportsImages(editor.schema, version);

  useEffect(() => trackTextFocus(editor), [editor]);

  useEffect(() => {
    const dom = editor.view.dom;
    // Chromium also supplies pointer coordinates for Shift+F10. Hit-testing them can
    // collapse a selection to the gap before its first paragraph.
    let byKey = false;
    const onKey = (event: KeyboardEvent) => {
      byKey = event.key === "ContextMenu" || (event.shiftKey && event.key === "F10");
    };
    const onPointer = () => { byKey = false; };
    const onMenu = (event: MouseEvent) => {
      const keyboard = byKey || (event.clientX === 0 && event.clientY === 0);
      byKey = false;
      // ED-CIJELI: Shift+F10 reports the shift key too, but it is the menu from the keyboard;
      // Shift + right click has coordinates and keeps the browser's own menu.
      if ((event.shiftKey && !keyboard) || editor.isDestroyed || !editor.isEditable) return;
      // NAR-5: in a cell the menu is the table's, from the pointer and from the keyboard alike.
      const cell = cellAtMenu(editor, event.target);
      const tableId = tableAtMenu(editor, event.target, keyboard && !cell);
      // Without charts (no work yet) a table can still be taken out from here, as before.
      const object = tableId && chartsAvailable ? null : objectAtMenu(editor, event.target, keyboard);
      // ED-POB-12: the place pointed at; from the keyboard, the caret.
      let pos = editor.state.selection.from;
      if (object) editor.commands.setNodeSelection(object.pos);
      else if (!keyboard && !tableId) {
        const hit = editor.view.posAtCoords({ left: event.clientX, ["top"]: event.clientY }); // ["top"]: see the API scanner
        const { empty, from, to } = editor.state.selection;
        if (hit && (empty || hit.pos < from || hit.pos > to)) editor.commands.setTextSelection(hit.pos);
        if (hit) pos = hit.pos;
        // ED-KRUG-01: in the text a mouse gets the ring. A long press of a finger and Shift+F10 keep this menu,
        // and so does a place with a finding to repair (ED-POB-12).
        if (lektaEntries(editor, pos).length === 0 && openRing?.current?.(event)) {
          event.preventDefault();
          return;
        }
      }
      const entries: readonly MenuEntry[] | null = tableId
        ? [{ kind: "heading", label: tableHr.dialogTitle },
          ...cellEntries(editor, cell), captionEntry,
          ...(chartsAvailable ? [{ kind: "item", id: "chartBar", label: tableHr.chartBar },
            { kind: "item", id: "chartLine", label: tableHr.chartLine },
            { kind: "item", id: "chartScatter", label: tableHr.chartScatter },
            { kind: "item", id: "chartPie", label: tableHr.chartPie }] as const : []),
          { kind: "item", id: "tableToText", label: convertHr.tableToText },
          ...(object ? [{ kind: "item", id: "removeObject", label: t.object.remove } as const] : [])]
        : object
        ? [{ kind: "heading", label: t.object.names[object.node.type.name] ?? t.object.other },
          ...(opensObject(editor, object) ? [{ kind: "item", id: "openObject", label: t.object.open } as const] : []),
          ...objectEntries(object),
          { kind: "item", id: "removeObject", label: t.object.remove }]
        : withLekta(editor, pos, withPlace(editor, textMenuEntries({
          role: "student", editable: true, hasSelection: !editor.state.selection.empty, canComment: true,
          ...selectionFacts(editor, version),
          indexable: version === 5 && !!editor.schema.marks.indexTerm,
          mac: onMac(), touch: window.matchMedia?.("(pointer: coarse)").matches === true,
        })));
      if (entries === null) return;
      event.preventDefault();
      let at = { x: event.clientX, y: event.clientY };
      if (keyboard && cell && event.target instanceof Element) {
        const r = event.target.getBoundingClientRect();
        at = { x: r.left, y: r.bottom };
      } else if (keyboard) {
        try {
          const c = editor.view.coordsAtPos(editor.state.selection.from);
          at = { x: c.left, y: c.bottom };
        } catch {
          const r = dom.getBoundingClientRect();
          at = { x: r.left, y: r.top };
        }
      }
      const { doc, selection } = editor.state;
      setOpen({ at, entries, tableId, object, cell, doc, selection, pos });
    };
    dom.addEventListener("keydown", onKey, true);
    dom.addEventListener("pointerdown", onPointer, true);
    dom.addEventListener("contextmenu", onMenu);
    return () => {
      dom.removeEventListener("keydown", onKey, true);
      dom.removeEventListener("pointerdown", onPointer, true);
      dom.removeEventListener("contextmenu", onMenu);
    };
  }, [chartsAvailable, editor, openRing, version]);

  // ED-POB-76: the palette's chart of the table in use.
  const chartInUse = (kind: ChartKind) => {
    const table = contextObject(editor);
    if (table?.kind === "table") void makeChart(kind, table.node.attrs.nodeId as string);
  };
  useToolbarActionRequest("chartBar", () => chartInUse("bar"), chartsAvailable);
  useToolbarActionRequest("chartLine", () => chartInUse("line"), chartsAvailable);
  useToolbarActionRequest("chartScatter", () => chartInUse("scatter"), chartsAvailable);
  useToolbarActionRequest("chartPie", () => chartInUse("pie"), chartsAvailable);

  // ED-CIJELI: Uredi and the palette ask for the same actions (selection-action-event.ts).
  useEffect(() => {
    const onRequest = (event: Event) => {
      const id = requestedAction(event);
      if (id === null || editor.isDestroyed || !editor.isEditable) return;
      event.preventDefault();
      run(id);
    };
    document.addEventListener(SELECTION_ACTION_EVENT, onRequest);
    return () => document.removeEventListener(SELECTION_ACTION_EVENT, onRequest);
  }, [editor, run]);

  const close = useCallback(() => setOpen(null), []);
  useEscLayer(open !== null, close);
  return (
    <>{indexing && <IndexTermDialog editor={editor} range={indexing} onClose={() => setIndexing(null)} />}
    <BelowBar><ContextMenu place={open ? placeAboveDock(editor.view.dom, open.at) : undefined} anchor={open?.at ?? null} entries={open?.entries ?? []} label={t.menuLabel}
      onSelect={(id) => {
        // Some commands use a saved position, others the current selection. Neither
        // may target a replacement object while the menu is open.
        if (!open || editor.isDestroyed || !editor.isEditable ||
            editor.state.doc !== open.doc || !editor.state.selection.eq(open.selection)) return;
        if (id === "indexTerm") { const { from, to } = open.selection; setIndexing({ from, to }); return; }
        if (runLektaEntry(editor, id, open.pos, commit, (result) => { if (result.message) toast(result.message); })) return;
        const chart = ({ chartBar: "bar", chartLine: "line", chartScatter: "scatter", chartPie: "pie" } as Record<string, ChartKind | undefined>)[id];
        if (open.tableId && chart) {
          void makeChart(chart, open.tableId);
        } else if (id === "tableToText") {
          const pos = open?.object?.pos ?? tablePos(editor, open?.tableId);
          if (pos !== null && editor.commands.setNodeSelection(pos)) run(id);
        } else if (runBlockAction(editor, id, open?.object?.pos ?? tablePos(editor, open?.tableId), open?.cell ?? null)) {
          return;
        } else if (open?.object) {
          if (id === "openObject") opensObject(editor, open.object)?.();
          else removeObject(editor, open.object);
        } else if (id.startsWith(PLACE)) runContextAction(editor, id.slice(PLACE.length) as ContextAction);
        else run(id);
      }} onClose={close} /></BelowBar></>
  );
}
