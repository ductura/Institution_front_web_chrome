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
import { firstRowIsHeader } from "./chart-header";
import { chartLink, linkedTableId, relinkedChart } from "./chart-link";
import type { ChartKind } from "./table-chart";
import { chartDrawing } from "./table-chart-kinds";

const TITLES: Readonly<Record<ChartKind, string>> = { bar: t.chartBar, line: t.chartLine, scatter: t.chartScatter, pie: t.chartPie };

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
  let found: { node: PmNode; at: number; number: number } | null = null;
  for (let index = 0, pos = 0; index < doc.childCount; index += 1) {
    const node = doc.child(index);
    if (node.type.name === "table") {
      number += 1;
      if (node.attrs.nodeId === nodeId) {
        if (found) return null;
        found = { node, at: pos, number };
      }
    }
    pos += node.nodeSize;
  }
  return found;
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
  if (at >= 0 && at < doc.content.size && doc.nodeAt(at)?.eq(picture)) return at;
  let found: number | null = null;
  doc.forEach((node, pos) => { if (found === null && node.eq(picture)) found = pos; });
  return found;
}

export function useTableChart(editor: Editor, workId: string, version: number | undefined) {
  const toast = useStudentToast();
  const inFlight = useRef(new Set<string>());
  const attachmentClient = useRef<ReturnType<typeof createApi> | null>(null);

  /** Draws the chart of a table: a new picture after it, or `replace` (an earlier chart of it) drawn anew in its place. */
  return async (kind: ChartKind, requestedId: string, replace?: { node: PmNode; at: number }) => {
    if (editor.isDestroyed || !imageAvailability(editor.schema, version, editor.isEditable, workId !== "").enabled) return;
    // The visible source number may refer to another table after a reorder. In v5 only the link proves the source.
    const tableId = replace && version === 5 ? linkedTableId(replace.node.attrs.chartSource) : requestedId;
    // Never send another table's data when the control still names the previous number.
    if (!tableId || tableId !== requestedId || (version === 5 && !editor.schema.nodes.image?.spec.attrs?.chartSource)) {
      return toast(t.chartChanged, "error");
    }
    if (inFlight.current.has(tableId)) return;
    const table = findTable(editor.state.doc, tableId);
    if (!table) return toast(t.chartChanged, "error");
    const snapshot = table.node;
    const currentTarget = () => {
      const current = findTable(editor.state.doc, tableId);
      if (!current || !current.node.eq(snapshot)) return null;
      const pos = replace ? findPicture(editor.state.doc, replace.node, replace.at) : null;
      if (replace && (replace.node.type.name !== "image" || pos === null ||
          (version === 4 && chartTableNumber(replace.node.attrs.source) !== current.number))) return null;
      return { current, pos };
    };
    if (replace && !currentTarget()) return toast(t.chartChanged, "error");
    const rows = snapshot.attrs.rows as readonly (readonly string[])[];
    // A new chart may find the header the table did not mark; drawing it again keeps what the student chose since.
    const marked = snapshot.attrs.header === true;
    const header = marked || (!replace && firstRowIsHeader(rows));
    const drawing = chartDrawing(rows, header, kind);
    if ("error" in drawing) return toast(drawing.error, "error");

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
      const link = version === 5 ? await chartLink(kind, tableId, header, rows) : null;
      if (editor.isDestroyed || !editor.isEditable) return;
      if (!currentTarget()) return toast(t.chartChanged, "error");
      const png = await drawing.png(ownerDocument);
      if (!png) return toast(t.chartFailed, "error");
      if (editor.isDestroyed || !editor.isEditable) return;
      if (!currentTarget()) return toast(t.chartChanged, "error");
      const stored = await uploadWorkImage(attachmentClient.current ??= createApi(), workId, png);
      if (!stored.ok) return toast(tableImageMessages.failed[stored.reason], "error");
      if (editor.isDestroyed || !editor.isEditable) return;
      const target = currentTarget();
      if (!target) return toast(t.chartChanged, "error");
      const { current, pos } = target;

      // Dispatch has no return value. A filter may reject the transaction even after a successful upload.
      const applyChart = (tr: Transaction, at: number, success: string) => {
        editor.view.dispatch(tr);
        const doc = editor.state.doc;
        const placed = at < doc.content.size ? doc.nodeAt(at) : null;
        if (doc === tr.before || placed?.type.name !== "image" ||
            placed.attrs.attachmentId !== stored.value.attachmentId ||
            placed.attrs.attachmentSha256 !== stored.value.attachmentSha256) {
          return toast(t.chartFailed, "error");
        }
        toast(drawing.note ? `${success} ${drawing.note}` : success);
      };
      const named = TITLES[kind];
      if (replace) {
        if (pos === null) return toast(t.chartChanged, "error");
        const was = replace.node.attrs;
        // The person's own caption stays; the default one follows the kind. The crop belonged to the old picture.
        const title = Object.values(TITLES).includes(was.title as string) ? named : was.title;
        const redrawn = closeHistory(editor.state.tr);
        const source = link && chartTableNumber(was.source) !== null ? t.chartSource(current.number) : was.source;
        redrawn.setNodeMarkup(pos, undefined, fittingAttrs({
          ...was, ...stored.value, title, source, crop: null, ...(link ? { chartSource: relinkedChart(link, was.chartSource, rows[0]?.length ?? 0) } : {}),
        }));
        if (!movedOn) redrawn.setSelection(NodeSelection.create(redrawn.doc, pos));
        return applyChart(redrawn, pos, t.chartRedrawn);
      }

      const figure = validBlockAtom("image", {
        ...stored.value,
        title: current.node.attrs.title || named,
        source: t.chartSource(current.number),
        widthPercent: 90, align: "center", landscape: false,
      });
      if (!figure) return toast(t.chartFailed, "error");
      const at = current.at + current.node.nodeSize;
      const image = editor.schema.nodes.image!.create({
        ...blockAtomToAttrs(figure), ...(link ? { chartSource: link } : {}),
      });
      const stayed = !movedOn;
      // The sheet says the same about the first row as the chart. On its own: with the insert beside it the table
      // would be given a new id, and an attribute step is not one the evidence takes. Undo still takes both at once.
      if (header !== marked) {
        editor.view.dispatch(closeHistory(editor.state.tr).setNodeMarkup(current.at, undefined, { ...current.node.attrs, header }));
        if (editor.state.doc.nodeAt(current.at)?.attrs.header !== header) return toast(t.chartFailed, "error");
      }
      const tr = editor.state.tr.insert(at, image);
      // Otherwise let ProseMirror map the user's current selection through the insertion.
      if (stayed && editor.view.hasFocus() && ownerDocument.hasFocus()) {
        tr.setSelection(NodeSelection.create(tr.doc, at)).scrollIntoView();
      }
      applyChart(tr, at, t.chartDone);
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

/** A v5 picture is bound to the table id, even when its visible source is user-written or out of date. */
export function linkedChartTable(doc: PmNode, link: unknown) {
  const id = linkedTableId(link);
  if (!id) return null;
  const target = findTable(doc, id);
  return target ? { id, number: target.number, at: target.at } : null;
}

/** The table an earlier chart picture names as its source, when the work still has it. */
export function chartSourceTable(doc: PmNode, source: unknown): { id: string; number: number } | null {
  const number = chartTableNumber(source);
  const id = number === null ? null : tableNumbered(doc, number);
  return id === null || number === null ? null : { id, number };
}
