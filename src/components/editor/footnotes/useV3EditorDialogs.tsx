"use client";

import { useEffect, useRef, useState, type ComponentProps, type ComponentType, type ReactNode } from "react";
import type { Editor } from "@tiptap/react";
import type { Attrs, Node } from "@tiptap/pm/model";
import { NodeSelection } from "@tiptap/pm/state";
import { createPortal } from "react-dom";

import type { FootnoteLike } from "@/domain/citation/footnote-words";
import { citationLabel } from "@/lib/document/citation-label";
import { asFieldText, type FieldSource } from "@/editor";
import { crossReferenceTargets } from "@/editor/cross-references";
import { CrossReferenceDialog } from "../crossref/CrossReferenceDialog";
import { PickTargetOnSheet } from "../crossref/PickTargetOnSheet";
import { jumpTo, recordJump } from "../crossref/jump-trail";
import { FootnoteDialog } from "./FootnoteDialog";
import { FootnoteWords } from "./FootnoteWords";
import { insertAcademicAtom, supportsAcademicAtoms, type AcademicAtom } from "./inline-atoms";

type Request = { kind: AcademicAtom; document: Node } & (
  | { mode: "insert"; from: number; to: number; picking?: true }
  | { mode: "read"; pos: number; node: Node; anchor: HTMLElement | null; edit: boolean; openedIn: Editor; editable: boolean; opening: number }
);

export type FootnotePreviewTarget = { preview?: { anchor: HTMLElement; onDismiss: () => void; edit?: boolean } };

/** The footnote dialog to open; the host passes its own (PIL-K-FUSNOTA), the old one is the default. */
export type FootnoteDialogComponent = ComponentType<ComponentProps<typeof FootnoteDialog> & FootnotePreviewTarget>;

export function useV3EditorDialogs(
  editor: Editor | null,
  confirmedWorkSchemaVersion: number | undefined,
  Footnote: FootnoteDialogComponent = FootnoteDialog,
  includeFirstLevelChapters = false,
) {
  const opening = useRef(0);
  const [request, setRequest] = useState<Request | null>(null);
  const active = editor && !editor.isDestroyed && supportsAcademicAtoms(editor.schema, confirmedWorkSchemaVersion)
    ? editor : null;

  useEffect(() => {
    if (!active) return;
    const view = active.view;
    const inspect = (pos: number, edit = false) => {
      const node = view.state.doc.nodeAt(pos);
      const kind = node?.type.name;
      if (!node || (kind !== "footnote" && kind !== "crossReference")) return false;
      const dom = view.nodeDOM(pos);
      const anchor = kind === "footnote" && dom instanceof HTMLElement ? dom : null;
      const { doc } = view.state;
      const editable = active.isEditable;
      const next = ++opening.current;
      setRequest(previous => ({
        kind, mode: "read", pos, node, anchor, edit, openedIn: active, editable, document: doc,
        opening: previous?.mode === "read" && previous.document === doc && previous.pos === pos ? previous.opening : next,
      }));
      return true;
    };
    // A touch or assistive click can have zero coordinates or land on a wrapped
    // label's edge. Resolve the actual atom before falling back to hit testing.
    const markPos = (event: KeyboardEvent | MouseEvent) => {
      const mark = event.target instanceof Element ? event.target.closest("[data-footnote], [data-cross-reference]") : null;
      const holder = mark?.parentNode;
      if (!mark || !holder || !view.dom.contains(mark)) return null;
      const pos = view.posAtDOM(holder, Array.prototype.indexOf.call(holder.childNodes, mark));
      return view.nodeDOM(pos) === mark ? pos : null;
    };
    const click = (event: MouseEvent) => {
      const pos = markPos(event);
      // ED-POB-02: a double click goes straight to the text of the note.
      const edit = event.detail >= 2;
      if (pos !== null && inspect(pos, edit)) { event.preventDefault(); return; }
      const hit = view.posAtCoords(new DOMRect(event.clientX, event.clientY));
      if (hit && hit.inside >= 0 && inspect(hit.inside, edit)) event.preventDefault();
    };
    // Both inline marks are focusable buttons: Enter and Space inspect them too.
    const key = (event: KeyboardEvent) => {
      // With a modifier it is a shortcut (ED-POB-77: Ctrl+Alt+Enter is the ring of the block).
      if (event.isComposing || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || (event.key !== "Enter" && event.key !== " ")) return;
      const { selection } = view.state;
      const pos = markPos(event) ?? (selection instanceof NodeSelection ? selection.from : null);
      if (pos !== null && inspect(pos)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    // Cancel the compatibility mouse press before ProseMirror focuses the
    // editable surface. Leave touchstart untouched so swiping can still scroll.
    const press = (event: MouseEvent) => {
      if (event.button !== 0 || !(event.target instanceof Element) || !event.target.closest("[data-cross-reference]")) return;
      event.preventDefault();
      event.stopPropagation();
    };
    view.dom.addEventListener("mousedown", press, true);
    view.dom.addEventListener("click", click);
    view.dom.addEventListener("keydown", key, true);
    return () => {
      view.dom.removeEventListener("mousedown", press, true);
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

  /** ED-POB-126: "@tablica" writes the reference at the caret, without the window. */
  const insertReference = active ? (targetId: string) => {
    if (active.isDestroyed || !active.isEditable) return false;
    const tr = insertAcademicAtom(active.state, confirmedWorkSchemaVersion, "crossReference", { targetId });
    if (!tr) return false;
    active.view.dispatch(tr);
    active.view.focus();
    return true;
  } : undefined;

  /** SVI-ALATI: the note written in the "Svi alati" window goes to the caret, through the same door as the dialog's. */
  const footnote = active ? {
    fits: () => !active.isDestroyed && active.isEditable && insertAcademicAtom(active.state, confirmedWorkSchemaVersion, "footnote", { text: "a" }) !== null,
    insert: (text: string, from?: FieldSource | null) => {
      if (active.isDestroyed || !active.isEditable) return false;
      const tr = insertAcademicAtom(active.state, confirmedWorkSchemaVersion, "footnote", { text });
      if (!tr) return false;
      active.view.dispatch(asFieldText(tr, from));
      active.view.focus();
      return true;
    },
  } : undefined;

  if (!active || !request || (request.mode === "read" && request.openedIn !== active)) {
    return { openInsert, insertReference, footnote, dialog: null };
  }
  const close = () => setRequest(null);
  const focusEditor = () => requestAnimationFrame(() => { if (!active.isDestroyed) active.view.focus(); });
  const closeToEditor = () => {
    close();
    focusEditor();
  };
  const writable = () => !active.isDestroyed && active.isEditable && active.state.doc === request.document;
  const insert = (attrs: Attrs, from?: FieldSource | null) => {
    if (request.mode !== "insert" || !writable()) return false;
    // While the target is picked on the sheet, the caret may have moved; the work has not (writable), so it goes back.
    if (request.picking) active.commands.setTextSelection({ from: request.from, to: request.to });
    const { selection } = active.state;
    if (selection.from !== request.from || selection.to !== request.to) return false;
    const tr = insertAcademicAtom(active.state, confirmedWorkSchemaVersion, request.kind, attrs);
    if (!tr) return false;
    active.view.dispatch(asFieldText(tr, from));
    return active.state.doc !== request.document;
  };
  // The whole mark is written anew, so `from` speaks of all the text of the note and not only of what the edit added.
  const change = (attrs?: Attrs, from?: FieldSource | null) => {
    if (request.mode !== "read" || !writable()) return false;
    const { pos, node } = request;
    // A plain field gives no `content`: written over formatted content it would drop the formatting and the citations.
    if (attrs && node.attrs.content && attrs.content === undefined) return false;
    const tr = active.state.tr;
    // What the dialog does not edit (the id of a note, the form of a reference) stays.
    if (attrs) tr.replaceWith(pos, pos + node.nodeSize, node.type.create({ ...node.attrs, ...attrs }));
    else tr.delete(pos, pos + node.nodeSize);
    active.view.dispatch(asFieldText(tr, from));
    return active.state.doc !== request.document;
  };

  let dialog: ReactNode = null;
  if (request.kind === "footnote") {
    // Formatted notes are part of the document from version 4 (contract §3.3).
    const formatting = (confirmedWorkSchemaVersion ?? 0) >= 4;
    const sources = (request.document.attrs.sources ?? []) as unknown[];
    if (request.mode === "insert") {
      dialog = <Footnote mode="insert" formatting={formatting} sources={sources}
        onSave={(text, from, content) => insert({ text, ...(content !== undefined && { content }) }, from)} onClose={closeToEditor} />;
    } else {
      let number = 0;
      request.document.nodesBetween(0, request.pos + 1, (node) => {
        if (node.type.name === "footnote") number++;
      });
      const text = request.node.attrs.text;
      if (typeof text === "string") {
        const words = request.node.attrs.content
          ? <FootnoteWords note={request.node.attrs as FootnoteLike} links cite={(cited) => citationLabel(cited, sources)} />
          : undefined;
        const note = { number, text, words, content: request.node.attrs.content };
        const preview = request.anchor ? { anchor: request.anchor, onDismiss: close, edit: request.edit } : undefined;
        // Keep the original form mounted so a new document revision cannot discard its local draft.
        // change() still checks the live document and permissions on every save and removal.
        dialog = request.editable
          ? <Footnote key={`${request.opening}:${request.edit}`} mode="edit" note={note} preview={preview} formatting={formatting} sources={sources}
              onSave={(next, from, content) => change({ text: next, ...(content !== undefined && { content }) }, from)} onRemove={() => change()} onClose={closeToEditor} />
          : <Footnote key={request.pos} mode="read" note={note} preview={preview} onClose={closeToEditor} />;
      }
    }
  } else if (request.mode === "insert" && request.picking) {
    dialog = <PickTargetOnSheet editor={active} onPick={(targetId) => {
      const applied = insert({ targetId });
      if (applied) closeToEditor();
      return applied;
    }} onClose={closeToEditor} onAbandon={close} />;
  } else if (request.mode === "insert") {
    dialog = <CrossReferenceDialog mode="insert" document={active.state.doc} includeFirstLevelChapters={includeFirstLevelChapters}
      onInsert={(targetId) => {
        const applied = insert({ targetId });
        if (applied) focusEditor();
        return applied;
      }} onPick={() => setRequest({ ...request, picking: true })} onRepair={(pos) => {
        const node = active.isDestroyed ? null : active.state.doc.nodeAt(pos);
        if (node?.type.name !== "crossReference" || !jumpTo(active, pos)) return;
        setRequest({
          kind: "crossReference", mode: "read", pos, node, anchor: null, edit: false, openedIn: active,
          editable: active.isEditable, document: active.state.doc, opening: ++opening.current,
        });
      }} onClose={closeToEditor} />;
  } else {
    const targetId = request.node.attrs.targetId;
    const dom = active.view.nodeDOM(request.pos);
    const follow = (id: string, touch: boolean) => {
      if (active.isDestroyed || active.state.doc !== request.document) return false;
      const matches = crossReferenceTargets(active.state.doc).filter((candidate) => candidate.id === id);
      const target = matches[0];
      if (!target || matches.length !== 1) return false;
      const chain = active.chain();
      if (active.state.doc.nodeAt(target.pos)?.isTextblock) chain.setTextSelection(target.pos + 1);
      else chain.setNodeSelection(target.pos);
      if (!chain.scrollIntoView().run()) return false;
      recordJump(active, request.pos);
      if (target.group !== "figures") closeToEditor();
      else {
        close();
        // Selection changes while the popover has focus need an explicit scroll.
        // On touch, do not focus the editable surface and reopen the keyboard.
        requestAnimationFrame(() => {
          if (active.isDestroyed || active.state.doc !== request.document || active.state.selection.from !== target.pos) return;
          if (!touch) active.view.focus();
          const figure = active.view.nodeDOM(target.pos);
          if (figure instanceof HTMLElement) figure.scrollIntoView({ block: "nearest", inline: "nearest" });
        });
      }
      return true;
    };
    const changed = (applied: boolean) => { if (applied) focusEditor(); return applied; };
    const remove = writable() ? () => changed(change()) : undefined;
    const retarget = writable() ? (id: string) => changed(change({ targetId: id })) : undefined;
    if (typeof targetId === "string") dialog = <CrossReferenceDialog key={request.pos} mode="read" document={active.state.doc}
      anchor={dom instanceof HTMLElement ? dom : active.view.dom}
      targetId={targetId} onFollow={follow} onRemove={remove} onChange={retarget} includeFirstLevelChapters={includeFirstLevelChapters} onClose={close} />;
  }
  // The caret and marker use viewport coordinates. Mount these popovers
  // outside the toolbar so its flex rules cannot override their width.
  return {
    openInsert,
    insertReference,
    footnote,
    dialog: request.kind === "crossReference" && dialog
      ? createPortal(dialog, active.view.dom.ownerDocument.body)
      : dialog,
  };
}
