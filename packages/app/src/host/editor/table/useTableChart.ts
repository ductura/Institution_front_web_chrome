import { useRef } from "react";
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as PmNode } from "@tiptap/pm/model";
import { NodeSelection, type Transaction } from "@tiptap/pm/state";

import { createApi } from "@/client/api";
import { tableImageMessages } from "@/components/editor/rich/table-image/messages.hr";
import { blockAtomToAttrs, fittingAttrs } from "../../../../../editor-core/src/editor/interop-v4";
import { validBlockAtom } from "../../../../../editor-core/src/editor/extensions-v4";
import { useStudentToast } from "../../student/toast/StudentToasts";
import { imageAvailability } from "../image/image-view";
import { uploadWorkImage } from "../image/upload-work-image";
import { tableHr as t } from "./messages.hr";
import { chartData, chartPng, type ChartKind } from "./table-chart";

export function tableAtMenu(editor: Editor, target: EventTarget | null, keyboard: boolean): string | null {
  const { selection, doc } = editor.state;
  if (keyboard) return selection instanceof NodeSelection && selection.node.type.name === "table"
    ? selection.node.attrs.nodeId as string | null
    : null;
  if (!(target instanceof Element)) return null;
  const table = target.closest('[data-atom="table"]');
  if (!table || !editor.view.dom.contains(table)) return null;
  const near = editor.view.posAtDOM(table, 0);
  for (const pos of [near, near - 1]) {
    if (pos < 0 || pos >= doc.content.size || editor.view.nodeDOM(pos) !== table) continue;
    const node = doc.nodeAt(pos);
    if (node?.type.name === "table" && typeof node.attrs.nodeId === "string") return node.attrs.nodeId;
  }
  return null;
}

function findTable(doc: PmNode, nodeId: string): { node: PmNode; at: number; number: number } | null {
  let number = 0;
  for (let index = 0, pos = 0; index < doc.childCount; index += 1) {
    const node = doc.child(index);
    if (node.type.name === "table") {
      number += 1;
      if (node.attrs.nodeId === nodeId) return { node, at: pos, number };
    }
    pos += node.nodeSize;
  }
  return null;
}

/** The number of the table a chart picture says it was drawn from ("... prema Tablici 2"); null for any other source. */
export function chartTableNumber(source: unknown): number | null {
  if (typeof source !== "string") return null;
  const found = /(\d+)$/u.exec(source);
  return found && source === t.chartSource(Number(found[1])) ? Number(found[1]) : null;
}

function tableNumbered(doc: PmNode, number: number): string | null {
  let seen = 0;
  for (let index = 0; index < doc.childCount; index += 1) {
    const node = doc.child(index);
    if (node.type.name === "table" && ++seen === number) return node.attrs.nodeId as string | null;
  }
  return null;
}

/** The picture with these bytes, at `at` when it still stands there. */
function findPicture(doc: PmNode, picture: PmNode, at: number): number | null {
  if (at < doc.content.size && doc.nodeAt(at)?.eq(picture)) return at;
  let found: number | null = null;
  doc.forEach((node, pos) => { if (found === null && node.eq(picture)) found = pos; });
  return found;
}

export function useTableChart(editor: Editor, workId: string, version: number | undefined) {
  const toast = useStudentToast();
  const inFlight = useRef(new Set<string>());
  const attachmentClient = useRef<ReturnType<typeof createApi> | null>(null);

  /** Draws the chart of a table: a new picture after it, or `replace` (an earlier chart of it) drawn anew in its place. */
  return async (kind: ChartKind, tableId: string, replace?: { node: PmNode; at: number }) => {
    if (editor.isDestroyed || inFlight.current.has(tableId) ||
        !imageAvailability(editor.schema, version, editor.isEditable, workId !== "").enabled) return;
    const table = findTable(editor.state.doc, tableId);
    if (!table) return toast(t.chartChanged, "error");
    const rows = table.node.attrs.rows as readonly (readonly string[])[];
    const data = chartData(rows, table.node.attrs.header === true);
    if (!data) return toast(t.chartNeedsNumbers, "error");

    const editorDom = editor.view.dom;
    const ownerDocument = editorDom.ownerDocument;
    const selection = editor.state.selection;
    let movedOn = false;
    const stopReveal = () => { movedOn = true; };
    const watchTransaction = ({ transaction }: { transaction: Transaction }) => {
      if (transaction.docChanged || (transaction.selectionSet && !transaction.selection.eq(selection))) stopReveal();
    };
    const watchFocus = (event: FocusEvent) => {
      if (event.target instanceof Node && !editorDom.contains(event.target)) stopReveal();
    };
    inFlight.current.add(tableId);
    editor.on("transaction", watchTransaction);
    ownerDocument.addEventListener("focusin", watchFocus);
    ownerDocument.addEventListener("scroll", stopReveal, true);
    try {
      const png = await chartPng(ownerDocument, data, kind);
      if (!png) return toast(t.chartFailed, "error");
      if (editor.isDestroyed || !editor.isEditable) return;
      const stored = await uploadWorkImage(attachmentClient.current ??= createApi(), workId, png);
      if (!stored.ok) return toast(tableImageMessages.failed[stored.reason], "error");
      if (editor.isDestroyed || !editor.isEditable) return;
      const current = findTable(editor.state.doc, tableId);
      if (!current || !current.node.eq(table.node)) return toast(t.chartChanged, "error");

      const named = kind === "bar" ? t.chartBar : t.chartLine;
      if (replace) {
        const pos = findPicture(editor.state.doc, replace.node, replace.at);
        if (pos === null) return toast(t.chartChanged, "error");
        const was = replace.node.attrs;
        // The person's own caption stays; the default one follows the kind. The crop belonged to the old picture.
        const title = was.title === t.chartBar || was.title === t.chartLine ? named : was.title;
        const redrawn = closeHistory(editor.state.tr);
        redrawn.setNodeMarkup(pos, undefined, fittingAttrs({ ...was, ...stored.value, title, crop: null }));
        if (!movedOn) redrawn.setSelection(NodeSelection.create(redrawn.doc, pos));
        editor.view.dispatch(redrawn);
        return toast(t.chartRedrawn);
      }

      const figure = validBlockAtom("image", {
        ...stored.value,
        title: current.node.attrs.title || named,
        source: t.chartSource(current.number),
        widthPercent: 90, align: "center", landscape: false,
      });
      if (!figure) return toast(t.chartFailed, "error");
      const at = current.at + current.node.nodeSize;
      const image = editor.schema.nodes.image!.create(blockAtomToAttrs(figure));
      const tr = editor.state.tr.insert(at, image);
      // Otherwise let ProseMirror map the user's current selection through the insertion.
      if (!movedOn && editor.view.hasFocus() && ownerDocument.hasFocus()) {
        tr.setSelection(NodeSelection.create(tr.doc, at)).scrollIntoView();
      }
      editor.view.dispatch(tr);
      toast(t.chartDone);
    } catch {
      toast(t.chartFailed, "error");
    } finally {
      editor.off("transaction", watchTransaction);
      ownerDocument.removeEventListener("focusin", watchFocus);
      ownerDocument.removeEventListener("scroll", stopReveal, true);
      inFlight.current.delete(tableId);
    }
  };
}

/** The table an earlier chart picture names as its source, when the work still has it. */
export function chartSourceTable(doc: PmNode, source: unknown): { id: string; number: number } | null {
  const number = chartTableNumber(source);
  const id = number === null ? null : tableNumbered(doc, number);
  return id === null || number === null ? null : { id, number };
}
