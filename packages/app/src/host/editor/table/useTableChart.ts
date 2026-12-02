import { useRef } from "react";
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { NodeSelection, type Transaction } from "@tiptap/pm/state";

import { createApi } from "@/client/api";
import { tableImageMessages } from "@/components/editor/rich/table-image/messages.hr";
import { blockAtomToAttrs } from "../../../../../editor-core/src/editor/interop-v4";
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

export function useTableChart(editor: Editor, workId: string, version: number | undefined) {
  const toast = useStudentToast();
  const inFlight = useRef(new Set<string>());
  const attachmentClient = useRef<ReturnType<typeof createApi> | null>(null);

  return async (kind: ChartKind, tableId: string) => {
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

      const figure = validBlockAtom("image", {
        ...stored.value,
        title: current.node.attrs.title || (kind === "bar" ? t.chartBar : t.chartLine),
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
