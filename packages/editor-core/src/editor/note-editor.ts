/**
 * ED-POB-38: the small editor a footnote is written in (contract v4 §3.3): one line of text with italic, bold and
 * links. Superscript and subscript are in its schema so that a note that already has them keeps them; nothing here
 * sets them yet, and a paste brings neither.
 */
import { Editor } from "@tiptap/core";
import Bold from "@tiptap/extension-bold";
import Document from "@tiptap/extension-document";
import History from "@tiptap/extension-history";
import Italic from "@tiptap/extension-italic";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import { closeHistory, isHistoryTransaction } from "@tiptap/pm/history";
import { Fragment, Slice, type Node as PmNode } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";

import { isAllowedTrimmedText } from "../document/document/forbidden";
import { MAX_FOOTNOTE_TEXT_CODE_POINTS, footnotePlainText, type FootnoteContentNode, type MarkV4, type TextNodeV4 } from "../document/document/schema";
import { validateFootnoteV4 } from "../document/document/validate-v4";
import { Link, Sub, Sup } from "./extensions-v4";
import type { FieldText } from "./field-text";
import { markToTiptapV4 } from "./interop-v4";

/** What a note field holds: `content` only while some of its text carries a mark. */
export type WrittenNote = { readonly text: string; readonly content: FootnoteContentNode[] | null };

const ORDER = ["bold", "italic", "sup", "sub", "link"];
const EDGES = [/^\p{White_Space}+/u, /\p{White_Space}+$/u] as const;

/** The field's text as runs of the document, spaces at the ends included. */
export function noteRuns(doc: PmNode): TextNodeV4[] {
  const runs: TextNodeV4[] = [];
  doc.descendants((node) => {
    if (!node.isText) return true;
    const marks = [...node.marks]
      .sort((a, b) => ORDER.indexOf(a.type.name) - ORDER.indexOf(b.type.name))
      .map((mark) => (mark.type.name === "link" ? { type: "link", href: String(mark.attrs.href) } : mark.type.name) as MarkV4);
    const text = node.text!.replace(/[\r\n\t]/g, " ");
    const last = runs[runs.length - 1];
    if (last && JSON.stringify(last.marks) === JSON.stringify(marks)) last.text += text;
    else runs.push({ type: "text", text, marks });
    return false;
  });
  return runs;
}

/** The note as the document writes it: `text` empty for an empty field, null when the document would refuse it. */
export function writtenNote(doc: PmNode): WrittenNote | null {
  const runs = noteRuns(doc);
  while (runs.length && !(runs[0]!.text = runs[0]!.text.replace(EDGES[0], ""))) runs.shift();
  while (runs.length && !(runs[runs.length - 1]!.text = runs[runs.length - 1]!.text.replace(EDGES[1], ""))) runs.pop();
  const text = footnotePlainText(runs);
  if (text === "") return { text, content: null };
  if (runs.every((run) => run.marks.length === 0)) {
    return isAllowedTrimmedText(text, MAX_FOOTNOTE_TEXT_CODE_POINTS) ? { text, content: null } : null;
  }
  return validateFootnoteV4({ type: "footnote", text, content: runs }, "$", [], 4) ? { text, content: runs } : null;
}

/** A paste as one line: the text of its blocks with a space between them, without superscript and subscript. */
function oneLine(slice: Slice, editor: Editor): Slice {
  const out: PmNode[] = [];
  slice.content.descendants((node) => {
    if (node.isText) out.push(node.mark(node.marks.filter((mark) => mark.type.name !== "sup" && mark.type.name !== "sub")));
    else if (node.isTextblock && out.length) out.push(editor.schema.text(" "));
    return true;
  });
  return new Slice(Fragment.from(out), 0, 0);
}

/** A paste, a cut and a drop are undone on their own, as in a plain field, not together with the typing around them. */
function ownUndoStep(view: EditorView): void {
  view.dispatch(closeHistory(view.state.tr));
  queueMicrotask(() => { if (!view.isDestroyed) view.dispatch(closeHistory(view.state.tr)); });
}

const letters = (text: string) => text.replace(/\p{White_Space}+/gu, "");

export function createNoteEditor({ element, initial, attributes, field, onChange }: {
  element: HTMLElement;
  /** The note's `content`, or its plain text. */
  initial: readonly FootnoteContentNode[] | string;
  attributes: Record<string, string>;
  /** Told of every input, so that it can say where the text came from (ED-POB-11). */
  field: FieldText;
  onChange: () => void;
}): Editor {
  const runs = typeof initial === "string"
    ? (initial === "" ? [] : [{ type: "text", text: initial }])
    : initial.flatMap((node) => (node.type === "text" ? [{ type: "text", text: node.text, marks: node.marks.map(markToTiptapV4) }] : []));
  let brought = { inputType: "", isTrusted: false };
  // What is being dragged within the field, from its drop until the transaction that carries it out.
  let ownDrag: { readonly start: number; readonly end: number } | null = null;
  // What an input replaces. The editor carries out some itself, without `beforeinput`: it is told from here.
  const replaces = (view: EditorView, inputType: string, isTrusted: boolean) => {
    const { from, to } = view.state.selection;
    brought = { inputType, isTrusted };
    field.before(brought, from - 1, to - 1);
  };
  const editor: Editor = new Editor({
    element,
    extensions: [Document.extend({ content: "paragraph" }), Paragraph, Text, History, Bold, Italic,
      Sup.extend({ addKeyboardShortcuts: () => ({}) }), Sub.extend({ addKeyboardShortcuts: () => ({}) }), Link],
    content: { type: "doc", content: [{ type: "paragraph", content: runs }] },
    // Typed asterisks and underscores stay letters.
    enableInputRules: false,
    enablePasteRules: false,
    editorProps: {
      attributes: { "data-work-text": "", role: "textbox", ...attributes },
      // A footnote has no line breaks.
      handleKeyDown: (view, event) => {
        if (!view.state.selection.empty && (event.key === "Delete" || event.key === "Backspace")) {
          replaces(view, event.key === "Delete" ? "deleteContentForward" : "deleteContentBackward", event.isTrusted);
        }
        return event.key === "Enter";
      },
      transformPasted: (slice) => oneLine(slice, editor),
      // A note cannot hold everything a copy can (a footnote of the copied words): then the plain text is taken, so that
      // no words are lost.
      handlePaste: (view, event, slice) => {
        const plain = event.clipboardData?.getData("text/plain") ?? "";
        if (!plain || letters(slice.content.textBetween(0, slice.content.size)) === letters(plain)) return false;
        view.dispatch(view.state.tr.insertText(plain.replace(/\s*[\r\n]+\s*/g, " ").replace(/\t/g, " ")).scrollIntoView());
        return true;
      },
      handleDOMEvents: {
        beforeinput: (view, event) => {
          replaces(view, event.inputType, event.isTrusted);
          return false;
        },
        cut: (view, event) => {
          ownUndoStep(view);
          replaces(view, "deleteByCut", event.isTrusted);
          return false;
        },
        paste: (view, event) => {
          field.paste(event);
          ownUndoStep(view);
          replaces(view, "insertFromPaste", event.isTrusted);
          return false;
        },
        drop: (view, event) => {
          ownUndoStep(view);
          // The field's own text moved or copied by the pointer is not text brought from outside.
          const { from, to } = view.state.selection;
          ownDrag = view.dragging ? { start: from - 1, end: to - 1 } : null;
          brought = { inputType: "insertFromDrop", isTrusted: event.isTrusted };
          return false;
        },
      },
    },
    onTransaction: ({ transaction }) => {
      if (transaction.docChanged) {
        const now = transaction.doc.textContent;
        let input = isHistoryTransaction(transaction) ? { inputType: "historyUndo", isTrusted: true } : brought;
        if (ownDrag && input.inputType === "insertFromDrop") {
          // A move is one transaction of two steps: the field is told of the removal first, so that the letters stay
          // what they were. Of a copy nothing is said.
          if (transaction.steps.length > 1) {
            const removal = { inputType: "deleteByDrag", isTrusted: input.isTrusted };
            field.before(removal, ownDrag.start, ownDrag.end);
            field.input(transaction.docs[1]!.textContent, removal);
          } else input = { inputType: "", isTrusted: input.isTrusted };
        }
        // A mark added or taken brings no text, so what the field knows of its letters stays.
        const marksOnly = now === transaction.before.textContent && input.inputType !== "insertFromPaste" && input.inputType !== "insertFromDrop";
        if (!marksOnly) field.input(now, input);
        brought = { inputType: "", isTrusted: false };
        ownDrag = null;
      }
      onChange();
    },
  });
  return editor;
}
