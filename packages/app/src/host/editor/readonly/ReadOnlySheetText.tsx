"use client";

// Dio 0 (Daniel 7. 12.): the teacher, live, sees the student's text drawn by the same editor
// the student writes in, read only, with the teacher's open comments marked in it, instead of a renderer of its own.
// The text is the verified live copy from the server (useLiveView), never what this device holds; nothing here saves.
// As SubmittedWork's ReadOnlyEditor, the editor owns a host div of its own, so React never draws into its DOM.
import { Editor, Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type TouchEvent } from "react";

import type { Extensions } from "@tiptap/core";

import type { LiveTextDocument, TextRange } from "@/components/teacher/comment-place";
import commentStyles from "@/components/teacher/LiveWorkView.module.css";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { ChapterNumbers } from "../../../../../editor-core/src/editor/chapter-numbers";
import { canonicalToTiptap } from "../../../../../editor-core/src/editor/interop";
import { canonicalToTiptapV3 } from "../../../../../editor-core/src/editor/interop-v3";
import { canonicalToTiptapV4 } from "../../../../../editor-core/src/editor/interop-v4";
import {
  coreExtensionsFor, createEditorExtensions, createEditorExtensionsV3, createEditorExtensionsV4, createEditorExtensionsV5,
} from "../../../../../editor-core/src/editor/schema";
import { createApi } from "../../../../../../src/client/api";
import { readAttachment, type AttachmentRead } from "../../../../../../src/client/work-attachments";
import { formulaViewPlugin } from "../formula/formula-view";
import { useFormulasReady } from "../formula/katex";
import { imageViewPlugin, supportsImages } from "../image/image-view";
import type { EffectiveStyle } from "../bibliography/student/styled-entries";
import { CitationLabels } from "../sources-mention/CitationLabels";
import { CaptionNumbers } from "../toc/caption-numbers";

import { sheetPrikazi, showCaptions } from "../toc/SheetToc";
import { editorRangeOf, textRangeOf } from "./text-range";

const MARKS = new PluginKey<DecorationSet>("ductura-readonly-comment-marks");

/** The teacher's open comments as marks over the text, set whole by a transaction meta; formulas drawn as in writing. */
const ReadOnlyLook = Extension.create({
  name: "readonlySheetLook",
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: MARKS,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, old) => (tr.getMeta(MARKS) as DecorationSet | undefined) ?? old.map(tr.mapping, tr.doc),
        },
        props: { decorations: (state) => MARKS.getState(state) },
      }),
      // Read only, so a click on a formula opens nothing.
      formulaViewPlugin(() => {}, () => false),
    ];
  },
});

/** The schema the student writes this version in, and the text projected into it with the same interop. */
function editorOf(document: LiveTextDocument): { version: number; extensions: () => Extensions; content: unknown } {
  // ED-OGL-POPISI: a v5 text in the v5 schema, so its list levels, alignment and strike show as written.
  if (document.schemaVersion === 5) return { version: 5, extensions: () => createEditorExtensionsV5(""), content: canonicalToTiptapV4(document) };
  if (document.schemaVersion === 4) return { version: 4, extensions: () => createEditorExtensionsV4(""), content: canonicalToTiptapV4(document) };
  if (document.schemaVersion === 3) return { version: 3, extensions: () => createEditorExtensionsV3(""), content: canonicalToTiptapV3(document) };
  return { version: 1, extensions: () => createEditorExtensions(""), content: canonicalToTiptap(document) };
}

/**
 * A picture as the writing editor draws it, but its hash is that of the bytes received, never the one the route states,
 * so the image view shows only bytes that match the attachment recorded in the text.
 */
export async function verifiedAttachment(read: () => Promise<AttachmentRead>): Promise<AttachmentRead> {
  const got = await read();
  if (got.kind !== "ready") return got;
  const digest = await crypto.subtle.digest("SHA-256", got.bytes as BufferSource);
  const sha256 = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return sha256 === got.sha256 ? { ...got, sha256 } : { kind: "unavailable" };
}

function markAll(editor: Editor, marks: readonly TextRange[]) {
  const { doc } = editor.state;
  const decorations = marks.flatMap((range) => {
    const at = editorRangeOf(doc, range);
    return at ? [Decoration.inline(at.from, at.to, { nodeName: "mark", class: commentStyles.mark })] : [];
  });
  editor.view.dispatch(editor.state.tr.setMeta(MARKS, DecorationSet.create(doc, decorations)).setMeta("addToHistory", false));
}

/** A work with formulas is drawn once their library is here, so its text does not move under the reader. */
export function ReadOnlySheetText(props: Parameters<typeof SheetText>[0]) {
  return useFormulasReady(props.document) ? <SheetText {...props} /> : <p role="status">Učitavanje…</p>;
}

function SheetText({ document, marks, onRange, label, insideReader = false, citationStyle }: {
  document: LiveTextDocument;
  marks: readonly TextRange[];
  /** The teacher's selection as a comment place (B-10); absent where nobody comments. */
  onRange?: (range: TextRange) => void;
  label?: string;
  /** One tab stop when a keyboard-accessible reading region owns scrolling and delegates focus. */
  insideReader?: boolean;
  /** The style of the submission this text is (D-332); without it citations are drawn in the default style. */
  citationStyle?: EffectiveStyle;
}) {
  const source = useMemo(() => editorOf(document), [document]);
  const content = source.content;
  const host = useRef<HTMLDivElement>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const latest = useRef(source);
  latest.current = source;
  const shown = useRef<unknown>(null);

  // One editor per schema version; a later copy of the same version only replaces its text.
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const start = latest.current;
    const extensions = [...start.extensions(), ChapterNumbers, CaptionNumbers, ReadOnlyLook];
    const made = new Editor({
      element,
      extensions,
      enableCoreExtensions: coreExtensionsFor(extensions),
      content: start.content as never,
      editable: false,
      injectCSS: false,
      editorProps: {
        attributes: {
          role: "textbox",
          "aria-multiline": "true",
          "aria-readonly": "true",
          "aria-label": label ?? messagesHr.liveView.documentLabel,
          tabindex: insideReader ? "-1" : "0",
          spellcheck: "false",
          class: "manuscript",
        },
      },
    });
    if (supportsImages(made.schema, start.version)) {
      let client: ReturnType<typeof createApi> | null = null;
      made.registerPlugin(imageViewPlugin(() => (id) => verifiedAttachment(() => readAttachment(client ??= createApi(), id))));
    }
    shown.current = start.content;
    setEditor(made);
    return () => { setEditor(null); made.destroy(); };
  }, [label, source.version, insideReader]);

  // A new verified copy replaces the text, and the marks are laid again over it.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (shown.current !== content) {
      editor.commands.setContent(content as never, { emitUpdate: false });
      shown.current = content;
    }
    markAll(editor, marks);
    // „Tablica 1.” and „Slika 1.” are numbered from the document, the same as while writing.
    showCaptions(editor.view, sheetPrikazi(editor.state.doc as unknown as Parameters<typeof sheetPrikazi>[0]));
  }, [editor, content, marks]);

  // The selection is read from the editor's positions, so an atom's drawn label never counts as text; the page's own
  // DOM reading of the selection (selectedRange) is not reached.
  const select = (event: MouseEvent | KeyboardEvent | TouchEvent) => {
    if (!onRange) return;
    event.stopPropagation();
    if (!editor || editor.isDestroyed) return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
    const dom = selection.getRangeAt(0);
    const root = editor.view.dom;
    if (!root.contains(dom.startContainer) || !root.contains(dom.endContainer)) return;
    const from = editor.view.posAtDOM(dom.startContainer, dom.startOffset);
    const to = editor.view.posAtDOM(dom.endContainer, dom.endOffset);
    const range = textRangeOf(editor.state.doc, Math.min(from, to), Math.max(from, to));
    if (range) onRange(range);
  };

  return (
    <div className="editor-surface" data-readonly-sheet="" onMouseUp={select} onTouchEnd={select} onKeyUp={select}>
      <div ref={host} />
      {editor && <CitationLabels editor={editor} shown={citationStyle} />}
    </div>
  );
}
