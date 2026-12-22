"use client";

// ED-CIJELI (§1.12 "Predano", B06, prototype mentor3.js): a submitted work shows its bar, a row of disabled editor
// buttons, and the text of the revision that was submitted in a real read-only editor instance (same schema and node
// views as the student editor, editable false), so tables, boxes and all marks look as they do while writing.
// The text comes from work.version.get for the receipt's document and revision. When the document cannot be parsed
// into the editor schema the plain renderer (submitted-text.ts) shows it; when the server does not answer the bar
// stays and the text says so (never invented).
import { Editor } from "@tiptap/core";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";

import { createApi } from "@/client/api";

import { coreExtensionsFor } from "../../../../../editor-core/src/editor/schema";
import { SheetLiterature, type LiteratureEditor } from "../../editor/bibliography/student/SheetLiterature";
import { CitationLabels } from "../../editor/sources-mention/CitationLabels";

import { submittedEditorContent, type SubmittedEditorContent } from "./submitted-editor";
import { submittedBlocksOf, wordsOf, type SubmittedBlock, type SubmittedRun } from "./submitted-text";
import { submittedWorkHr as t } from "./submitted-work.messages.hr";

type Loaded = { readonly blocks: readonly SubmittedBlock[]; readonly editor: SubmittedEditorContent | null };
type Shown = { kind: "loading" } | ({ kind: "text" } & Loaded) | { kind: "unavailable" };

async function readSubmittedDocument(documentId: string, revision: number): Promise<unknown> {
  try {
    const answer = await createApi()("work.version.get", { params: { documentId, revision: String(revision) }, query: {}, body: undefined });
    if (!answer.ok || !("document" in answer.body)) return null;
    return JSON.parse(answer.body.document);
  } catch {
    return null;
  }
}

/** The blocks of one submitted revision, or null when it cannot be read. */
export async function readSubmittedBlocks(documentId: string, revision: number): Promise<readonly SubmittedBlock[] | null> {
  return submittedBlocksOf(await readSubmittedDocument(documentId, revision));
}

async function readLoaded(documentId: string, revision: number): Promise<Loaded | null> {
  const raw = await readSubmittedDocument(documentId, revision);
  const blocks = submittedBlocksOf(raw);
  if (blocks === null) return null;
  return { blocks, editor: submittedEditorContent(raw) };
}

function Runs({ runs }: { runs: readonly SubmittedRun[] }): ReactNode {
  return runs.map((run, i) => {
    let node: ReactNode = run.text;
    if (run.sub) node = <sub>{node}</sub>;
    if (run.sup) node = <sup>{node}</sup>;
    if (run.italic) node = <em>{node}</em>;
    if (run.bold) node = <strong>{node}</strong>;
    return <Fragment key={i}>{node}</Fragment>;
  });
}

/** A v5 list item's level as an indent; every other block is left as it was. */
function levelStyle(b: SubmittedBlock): { "data-level"?: number; style?: { marginInlineStart: string } } {
  return b.listLevel ? { "data-level": b.listLevel, style: { marginInlineStart: `${b.listLevel * 1.5}em` } } : {};
}

function Blocks({ blocks }: { blocks: readonly SubmittedBlock[] }): ReactNode {
  const out: ReactNode[] = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const b = blocks[i]!;
    if (b.kind === "bullet") {
      const items: SubmittedBlock[] = [];
      while (i < blocks.length && blocks[i]!.kind === "bullet") { items.push(blocks[i]!); i += 1; }
      i -= 1;
      out.push(<ul key={items[0]!.id}>{items.map((item) => <li key={item.id} {...levelStyle(item)}><Runs runs={item.runs} /></li>)}</ul>);
    } else if (b.kind === "heading") {
      const H = (`h${Math.min(b.level + 1, 6)}`) as "h2";
      out.push(<H key={b.id}><Runs runs={b.runs} /></H>);
    } else if (b.kind === "quote") {
      out.push(<blockquote key={b.id}><Runs runs={b.runs} /></blockquote>);
    } else {
      out.push(<p key={b.id} {...levelStyle(b)}>{b.number ? `${b.number} ` : null}<Runs runs={b.runs} /></p>);
    }
  }
  return out;
}

/** The real editor with editable false; the same `manuscript` class and ProseMirror styles as the student sheet. */
function ReadOnlyEditor({ source, assignmentId, onEditor }: { source: SubmittedEditorContent; assignmentId?: string; onEditor?: (editor: Editor | null) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const editor = new Editor({
      element,
      extensions: source.extensions,
      enableCoreExtensions: coreExtensionsFor(source.extensions),
      content: source.content as never,
      editable: false,
      injectCSS: false, // app/prosemirror.css
      editorProps: {
        attributes: {
          role: "textbox",
          "aria-multiline": "true",
          "aria-readonly": "true",
          "aria-label": t.text,
          tabindex: "0",
          class: "manuscript",
        },
      },
    });
    setEditor(editor);
    onEditor?.(editor);
    return () => { onEditor?.(null); setEditor(null); editor.destroy(); };
  }, [source, onEditor]);
  // Codex review of 1724e833: the citations show their author, year and locator in the institution's style, as while
  // writing; the node itself renders an empty span.
  // The notes and the list of literature stand under the text, read-only, as on the writing sheet (sheetBottom): in
  // the footnote system the citations are bare numbers and ordinary notes are atoms with an empty span.
  return (
    <>
      <div ref={host} data-submitted-text="" data-submitted-editor="" />
      {editor && <CitationLabels editor={editor} assignmentId={assignmentId} />}
      {editor && <SheetLiterature editor={editor as unknown as LiteratureEditor} assignmentId={assignmentId} readOnly />}
    </>
  );
}

export function SubmittedWork({ documentId, revision, assignmentId, showToolbar = true, onEditor, onWordCount, onBlocks }: {
  documentId: string | undefined;
  revision: number | undefined;
  assignmentId?: string;
  /** The shared workspace already supplies the locked toolbar. */
  showToolbar?: boolean;
  onEditor?: (editor: Editor | null) => void;
  /** Count the immutable snapshot, including the plain-renderer fallback. */
  onWordCount?: (words: number | null) => void;
  /** The blocks of the text shown, or null when it could not be read. */
  onBlocks?: (blocks: readonly SubmittedBlock[] | null) => void;
}) {
  const [shown, setShown] = useState<Shown>(documentId === undefined || revision === undefined ? { kind: "unavailable" } : { kind: "loading" });
  useEffect(() => {
    if (documentId === undefined || revision === undefined) { setShown({ kind: "unavailable" }); return; }
    let live = true;
    void readLoaded(documentId, revision).then((loaded) => {
      if (live) setShown(loaded === null ? { kind: "unavailable" } : { kind: "text", ...loaded });
    });
    return () => { live = false; };
  }, [documentId, revision]);

  const words = shown.kind === "text" ? wordsOf(shown.blocks) : null;
  useEffect(() => { onWordCount?.(words); }, [onWordCount, words]);
  const read = shown.kind === "text" ? shown.blocks : null;
  useEffect(() => { if (shown.kind !== "loading") onBlocks?.(read); }, [onBlocks, read, shown.kind]);
  return (
    <div data-submitted-work="">
      {showToolbar && <div role="toolbar" aria-label={t.bar} data-submitted-bar="">
        {t.tools.map((label) => <button key={label} type="button" disabled aria-label={label} title={label}>{label}</button>)}
        <span>{t.barNote}</span>
        {words !== null && <span> {t.words.replace("{count}", String(words))}</span>}
      </div>}
      {shown.kind === "loading" && <p role="status">{t.loading}</p>}
      {shown.kind === "unavailable" && <p role="status">{t.unavailable}</p>}
      {shown.kind === "text" && (shown.editor
        ? <ReadOnlyEditor source={shown.editor} assignmentId={assignmentId} onEditor={onEditor} />
        : (
          <article aria-label={t.text} data-submitted-text="" tabIndex={0}>
            <Blocks blocks={shown.blocks} />
          </article>
        ))}
    </div>
  );
}
