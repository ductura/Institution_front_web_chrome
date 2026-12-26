// WEB-V21-STEM-KOD-BLOK: što editor prikazuje za blok koda. Prikaz = brojevi redaka, naslov ispisa i bojenje
// kroz ProseMirror dekoracije; plugin nikad ne mijenja dokument. Bez bojenja (biblioteka ne radi) blok se
// i dalje prikazuje s brojevima redaka. Tab/Shift+Tab daje `extensions-v4.ts`.
import type { Node as PmNode, Schema } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView, type NodeView } from "@tiptap/pm/view";

import { changesPlainTextOnly } from "../../../../../editor-core/src/editor/text-only-edit";
import { askForCaption } from "../caption/caption-edit.ts";
import { CAPTION_EDIT } from "../../../../../editor-core/src/editor/table-view.ts";
import { highlightRanges, isCodeLanguage, lineCount, type CodeLanguage, type HighlightRange } from "./highlight.ts";
import { codeBlockHr as t } from "./messages.hr.ts";
import styles from "./CodeBlock.module.css";

export type CodeBlockAvailability = { enabled: true } | { enabled: false; reason: string };

/** Blok koda postoji samo u shemi v4 (čvor `codeBlock` sa `language` i `caption`). */
export function supportsCodeBlocks(schema: Schema, schemaVersion: number | undefined): boolean {
  const node = schema.nodes.codeBlock;
  return (schemaVersion === 4 || schemaVersion === 5) && !!node && !node.isInline && !!node.spec.attrs && "language" in node.spec.attrs && "caption" in node.spec.attrs;
}

export function codeBlockAvailability(schema: Schema, schemaVersion: number | undefined, editable: boolean): CodeBlockAvailability {
  if (!supportsCodeBlocks(schema, schemaVersion)) return { enabled: false, reason: t.disabledSchema };
  if (!editable) return { enabled: false, reason: t.disabledReadOnly };
  return { enabled: true };
}

/** Akcija uz blok (npr. „Pokreni testove”): puni je drugi zadatak preko `actions`; ovdje se samo prikazuje. */
export type CodeBlockAction = { readonly id: string; readonly label: string; readonly run: () => void };
export type CodeBlockInfo = { readonly pos: number; readonly language: CodeLanguage | null; readonly code: string };
export type CodeBlockActions = (block: CodeBlockInfo) => readonly CodeBlockAction[];

export const codeViewKey = new PluginKey<DecorationSet>("ductura-code-block-view");

const rangesCache = new WeakMap<PmNode, HighlightRange[] | null>();
function rangesOf(node: PmNode): HighlightRange[] | null {
  if (rangesCache.has(node)) return rangesCache.get(node)!;
  const found = highlightRanges(node.textContent, isCodeLanguage(node.attrs.language) ? node.attrs.language : null);
  rangesCache.set(node, found);
  return found;
}

/** Prototype stem.js: a listing has no line numbers past this many lines. */
export const MAX_NUMBERED_LINES = 400;

/** Event a block's header sends to the editor's DOM; the host opens the dialog or tells the result of copying. */
export const CODE_BLOCK_EVENT = "ductura-code-block";
export type CodeBlockEventDetail = { readonly kind: "edit"; readonly pos: number } | { readonly kind: "copied"; readonly ok: boolean };

/** Colouring, and every block's listing number (prototype stem.js `d.lst`, "Ispis n."), the same count as
 *  the cross-references and the sheet's "Popis ispisa". The number rides on a node decoration so a block
 *  is drawn again when one above it comes or goes. */
export function highlightDecorations(doc: PmNode): DecorationSet {
  const decorations: Decoration[] = [];
  let listing = 0;
  doc.descendants((node, pos) => {
    if (node.type.name !== "codeBlock") return;
    listing += 1;
    decorations.push(Decoration.node(pos, pos + node.nodeSize, {}, { listing }));
    for (const range of rangesOf(node) ?? []) {
      decorations.push(Decoration.inline(pos + 1 + range.from, pos + 1 + range.to, { class: range.className }));
    }
    return false;
  });
  return DecorationSet.create(doc, decorations);
}

function listingOf(decorations: readonly Decoration[]): number {
  for (const d of decorations) if (typeof (d.spec as { listing?: unknown }).listing === "number") return (d.spec as { listing: number }).listing;
  return 0;
}

function headButton(label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("mousedown", (e) => e.preventDefault()); // keep the caret in the text
  button.addEventListener("click", onClick);
  return button;
}

/** The blocks drawn in each editor, so a change of `editable` (which leaves node views alone) can redraw their headers. */
const drawnBlocks = new WeakMap<EditorView, Set<() => void>>();

function drawCodeBlock(initial: PmNode, view: EditorView, getPos: () => number | undefined, initialDecorations: readonly Decoration[], actions: () => CodeBlockActions | undefined): NodeView {
  let node = initial;
  let listing = listingOf(initialDecorations);
  const dom = document.createElement("div");
  dom.className = styles.block!;
  dom.setAttribute("data-code-block", "");
  const head = document.createElement("div");
  head.className = styles.head!;
  head.contentEditable = "false";
  const body = document.createElement("div");
  body.className = styles.body!;
  const gutter = document.createElement("div");
  gutter.className = styles.gutter!;
  gutter.contentEditable = "false";
  gutter.setAttribute("aria-hidden", "true");
  const pre = document.createElement("pre");
  pre.className = styles.pre!;
  const code = document.createElement("code");
  pre.append(code);
  body.append(gutter, pre);
  const bar = document.createElement("div");
  bar.className = styles.actions!;
  bar.contentEditable = "false";
  dom.append(head, body, bar);
  const send = (detail: CodeBlockEventDetail) => view.dom.dispatchEvent(new CustomEvent(CODE_BLOCK_EVENT, { bubbles: true, detail }));
  const edit = () => { const pos = getPos(); if (pos !== undefined) send({ kind: "edit", pos }); };
  const copy = async () => {
    let ok = true;
    try { await navigator.clipboard.writeText(node.textContent); } catch { ok = false; }
    send({ kind: "copied", ok });
  };
  const paint = () => {
    const editable = view.editable;
    const text = typeof node.attrs.caption === "string" ? node.attrs.caption : "";
    const language = isCodeLanguage(node.attrs.language) ? node.attrs.language : null;
    const title = document.createElement("span");
    title.className = styles.title!;
    title.setAttribute("data-code-title", "");
    const number = document.createElement("b");
    number.textContent = t.listingNumber(listing);
    title.append(number);
    if (text !== "") title.append(` ${text}`);
    else if (editable) { const none = document.createElement("i"); none.textContent = t.untitled; title.append(" ", none); }
    // A title being written on the sheet (caption/caption-inline.ts) keeps its header; only its number follows the work.
    const written = editable ? head.querySelector(`[${CAPTION_EDIT}]`) : null;
    if (written?.previousSibling) written.previousSibling.textContent = `${number.textContent} `;
    else {
      head.replaceChildren(title);
      if (editable) head.append(headButton(t.languageButton(language === null ? t.languageNoneShort : t.languageNames[language]), edit), headButton(t.captionButton, () => { const pos = getPos(); if (pos !== undefined) askForCaption(view.dom, { pos }); }));
      head.append(headButton(t.copy, () => { void copy(); }));
    }
    if (language !== null) dom.setAttribute("data-language", language); else dom.removeAttribute("data-language");
    const lines = lineCount(node.textContent);
    gutter.replaceChildren(...(lines > MAX_NUMBERED_LINES ? [] : Array.from({ length: lines }, (_, i) => {
      const line = document.createElement("div"); // one block per number: survives the editor's `white-space: normal` on non-editable nodes
      line.textContent = String(i + 1);
      return line;
    })));
    bar.replaceChildren();
    const pos = getPos();
    const list = pos === undefined ? [] : actions()?.({ pos, language, code: node.textContent }) ?? [];
    for (const action of list) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = action.label;
      button.setAttribute("data-code-action", action.id);
      button.addEventListener("click", action.run);
      bar.append(button);
    }
    bar.hidden = list.length === 0;
  };
  paint();
  let drawn = drawnBlocks.get(view);
  if (!drawn) { drawn = new Set(); drawnBlocks.set(view, drawn); }
  drawn.add(paint);
  return {
    dom,
    contentDOM: code,
    // Keys and clicks on the header and the action bar belong to their buttons, not to the editor's shortcuts.
    stopEvent: (event) => event.target instanceof Node && (head.contains(event.target) || bar.contains(event.target)),
    destroy: () => { drawnBlocks.get(view)?.delete(paint); },
    update: (next, decorations) => {
      if (next.type !== node.type) return false;
      node = next;
      listing = listingOf(decorations);
      paint();
      return true;
    },
    ignoreMutation: (mutation) => !code.contains(mutation.target),
  };
}

/** Crta blokove koda (zaglavlje „Ispis n.”, brojevi redaka, akcije) i boji ih; `actions` se čita pri svakom crtanju. */
export function codeViewPlugin(actions: () => CodeBlockActions | undefined): Plugin {
  return new Plugin({
    key: codeViewKey,
    state: {
      init: (_config, state) => highlightDecorations(state.doc),
      // Typing plain text outside a code block changes no listing: the decorations only move.
      apply: (tr, old) => !tr.docChanged ? old : changesPlainTextOnly(tr, (block) => block.type.name === "codeBlock") ? old.map(tr.mapping, tr.doc) : highlightDecorations(tr.doc),
    },
    view: (view) => {
      let editable = view.editable;
      return {
        update: (next) => {
          if (next.editable === editable) return;
          editable = next.editable;
          for (const paint of drawnBlocks.get(next) ?? []) paint();
        },
      };
    },
    props: {
      nodeViews: { codeBlock: (node, view, getPos, decorations) => drawCodeBlock(node, view, getPos, decorations, actions) },
      decorations: (state) => codeViewKey.getState(state),
    },
  });
}