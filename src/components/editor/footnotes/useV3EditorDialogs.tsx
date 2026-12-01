"use client";

import { useEffect, useState, type ComponentProps, type ComponentType, type ReactNode } from "react";
import type { Editor } from "@tiptap/react";
import type { Attrs, Node } from "@tiptap/pm/model";
import { NodeSelection } from "@tiptap/pm/state";
import { createPortal } from "react-dom";

import { crossReferenceTargets } from "@/editor/cross-references";
import { CrossReferenceDialog } from "../crossref/CrossReferenceDialog";
import { FootnoteDialog } from "./FootnoteDialog";
import { insertAcademicAtom, supportsAcademicAtoms, type AcademicAtom } from "./inline-atoms";

type Request = { kind: AcademicAtom; document: Node } & (
  | { mode: "insert"; from: number; to: number }
  | { mode: "read"; pos: number; node: Node; anchor: HTMLElement | null }
);

export type FootnotePreviewTarget = { preview?: { anchor: HTMLElement; onDismiss: () => void } };

/** The footnote dialog to open; the host passes its own (PIL-K-FUSNOTA), the old one is the default. */
export type FootnoteDialogComponent = ComponentType<ComponentProps<typeof FootnoteDialog> & FootnotePreviewTarget>;

export function useV3EditorDialogs(
  editor: Editor | null,
  confirmedWorkSchemaVersion: number | undefined,
  Footnote: FootnoteDialogComponent = FootnoteDialog,
) {
  const [request, setRequest] = useState<Request | null>(null);
  const active = editor && !editor.isDestroyed && supportsAcademicAtoms(editor.schema, confirmedWorkSchemaVersion)
    ? editor : null;

  useEffect(() => {
    if (!active) return;
    const view = active.view;
    const inspect = (pos: number) => {
      const node = view.state.doc.nodeAt(pos);
      const kind = node?.type.name;
      if (!node || (kind !== "footnote" && kind !== "crossReference")) return false;
      const dom = view.nodeDOM(pos);
      const anchor = kind === "footnote" && dom instanceof HTMLElement ? dom : null;
      setRequest({ kind, mode: "read", pos, node, anchor, document: view.state.doc });
      return true;
    };
    const click = (event: MouseEvent) => {
      const hit = view.posAtCoords(new DOMRect(event.clientX, event.clientY));
      if (hit && hit.inside >= 0 && inspect(hit.inside)) event.preventDefault();
    };
    // Both inline marks are focusable buttons: Enter and Space inspect them too.
    const markPos = (event: KeyboardEvent) => {
      const mark = event.target instanceof Element ? event.target.closest("[data-footnote], [data-cross-reference]") : null;
      const holder = mark?.parentNode;
      if (!mark || !holder || !view.dom.contains(mark)) return null;
      return view.posAtDOM(holder, Array.prototype.indexOf.call(holder.childNodes, mark));
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const { selection } = view.state;
      const pos = markPos(event) ?? (selection instanceof NodeSelection ? selection.from : null);
      if (pos !== null && inspect(pos)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    view.dom.addEventListener("click", click);
    view.dom.addEventListener("keydown", key, true);
    return () => {
      view.dom.removeEventListener("click", click);
      view.dom.removeEventListener("keydown", key, true);
    };
  }, [active]);

  const openInsert = active ? (kind: AcademicAtom) => {
    if (active.isDestroyed || !active.isEditable) return false;
    const { doc, selection } = active.state;
    setRequest({ kind, mode: "insert", document: doc, from: selection.from, to: selection.to });
    return true;
  } : undefined;

  if (!active || !request) return { openInsert, dialog: null };
  const close = () => setRequest(null);
  const focusEditor = () => requestAnimationFrame(() => { if (!active.isDestroyed) active.view.focus(); });
  const closeToEditor = () => {
    close();
    focusEditor();
  };
  const writable = () => !active.isDestroyed && active.isEditable && active.state.doc === request.document;
  const insert = (attrs: Attrs) => {
    if (request.mode !== "insert" || !writable()) return false;
    const { selection } = active.state;
    if (selection.from !== request.from || selection.to !== request.to) return false;
    const tr = insertAcademicAtom(active.state, confirmedWorkSchemaVersion, request.kind, attrs);
    if (!tr) return false;
    active.view.dispatch(tr);
    return active.state.doc !== request.document;
  };
  const change = (attrs?: Attrs) => {
    if (request.mode !== "read" || !writable()) return false;
    const { pos, node } = request;
    const tr = active.state.tr;
    if (attrs) tr.replaceWith(pos, pos + node.nodeSize, node.type.create(attrs));
    else tr.delete(pos, pos + node.nodeSize);
    active.view.dispatch(tr);
    return active.state.doc !== request.document;
  };

  let dialog: ReactNode = null;
  if (request.kind === "footnote") {
    if (request.mode === "insert") {
      dialog = <Footnote mode="insert" onSave={(text) => insert({ text })} onClose={closeToEditor} />;
    } else {
      let number = 0;
      request.document.nodesBetween(0, request.pos + 1, (node) => {
        if (node.type.name === "footnote") number++;
      });
      const text = request.node.attrs.text;
      if (typeof text === "string") {
        const note = { number, text };
        const preview = request.anchor ? { anchor: request.anchor, onDismiss: close } : undefined;
        dialog = writable()
          ? <Footnote key={request.pos} mode="edit" note={note} preview={preview}
              onSave={(next) => change({ text: next })} onRemove={() => change()} onClose={closeToEditor} />
          : <Footnote key={request.pos} mode="read" note={note} preview={preview} onClose={closeToEditor} />;
      }
    }
  } else if (request.mode === "insert") {
    dialog = <CrossReferenceDialog mode="insert" document={active.state.doc}
      anchor={active.view.dom} getAnchorRect={() => active.view.coordsAtPos(active.state.selection.from)}
      onInsert={(targetId) => {
        const applied = insert({ targetId });
        if (applied) focusEditor();
        return applied;
      }} onClose={close} />;
  } else {
    const targetId = request.node.attrs.targetId;
    const dom = active.view.nodeDOM(request.pos);
    const follow = (id: string) => {
      if (active.isDestroyed) return;
      const target = crossReferenceTargets(active.state.doc).find((candidate) => candidate.id === id);
      if (!target) return;
      const chain = active.chain();
      if (active.state.doc.nodeAt(target.pos)?.isTextblock) chain.setTextSelection(target.pos + 1);
      else chain.setNodeSelection(target.pos);
      chain.scrollIntoView().run();
      closeToEditor();
    };
    const remove = writable() ? () => {
      const applied = change();
      if (applied) focusEditor();
      return applied;
    } : undefined;
    if (typeof targetId === "string") dialog = <CrossReferenceDialog key={request.pos} mode="read" document={active.state.doc}
      anchor={dom instanceof HTMLElement ? dom : active.view.dom}
      targetId={targetId} onFollow={follow} onRemove={remove} onClose={close} />;
  }
  // The caret and marker use viewport coordinates. Mount these popovers
  // outside the toolbar so its flex rules cannot override their width.
  return {
    openInsert,
    dialog: request.kind === "crossReference" && dialog
      ? createPortal(dialog, active.view.dom.ownerDocument.body)
      : dialog,
  };
}
