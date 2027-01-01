"use client";

// ED-CIJELI (§1.12 "Predano", B06, prototype mentor3.js): a submitted work shows its bar, a row of disabled editor
// buttons, and the text of the revision that was submitted in a real read-only editor instance (same schema and node
// views as the student editor, editable false), so tables, boxes and all marks look as they do while writing.
// The text comes from work.version.get for the receipt's document and revision. When the document cannot be parsed
// into the editor schema the plain renderer (submitted-text.ts) shows it; when the server does not answer the bar
// stays and the text says so (never invented). Submitted slides are shown by SubmittedSlides; work.version.get answers
// 503 for them today, so on a slides assignment they are then read as the sheet summary reads a submitted sheet
// (evidence.open.post). A text work never takes that way.
import { Editor } from "@tiptap/core";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { createApi } from "@/client/api";

import { coreExtensionsFor } from "../../../../../editor-core/src/editor/schema";
import { effectiveStyle, type EffectiveStyle } from "../../editor/bibliography/student/styled-entries";
import { SheetLiterature, type LiteratureEditor } from "../../editor/bibliography/student/SheetLiterature";
import { institutionStyleOf, type InstitutionStyleRead } from "../../editor/citation-styles/use-institution-style";
import { CitationLabels } from "../../editor/sources-mention/CitationLabels";

import type { SlidesDocument } from "../../../../../editor-core/src/slides/index.ts";
import { parseRevisionDocument } from "../../shared/slides/document.ts";
import { submissionStyleHr } from "../../shared/submission-style/messages.hr";
import { unknownPrint } from "../../shared/print-versions";
import { readStudentSubmissionStyle } from "../../shared/submission-styles";
import { readTeam } from "../work-team/read";
import { cssSign } from "../../../../../editor-core/src/lists/numbering";

import { SubmittedSlides } from "./SubmittedSlides";
import { submittedEditorContent, type SubmittedEditorContent } from "./submitted-editor";
import { submittedBlocksOf, wordsOf, type SubmittedBlock, type SubmittedRun } from "./submitted-text";
import { submittedWorkHr as t } from "./submitted-work.messages.hr";

type Loaded =
  | { readonly kind: "text"; readonly blocks: readonly SubmittedBlock[]; readonly editor: SubmittedEditorContent | null }
  | { readonly kind: "slides"; readonly document: SlidesDocument }
  | { readonly kind: "unavailable" };
type Shown = { readonly kind: "loading" } | Loaded;

const UNAVAILABLE: Loaded = { kind: "unavailable" };

async function slidesOf(revision: number, text: string): Promise<Loaded> {
  const read = await parseRevisionDocument(revision, text);
  return read.kind === "ready" ? { kind: "slides", document: read.document } : UNAVAILABLE;
}

/**
 * A submitted work is opened only when it is the student's own or already the saved document of their team.
 * When that cannot be established the answer is "no".
 */
async function mayOpenSubmitted(assignmentId: string, documentId: string): Promise<boolean> {
  const call = createApi();
  const team = await readTeam(call, assignmentId);
  if (team.kind !== "ok") return false;
  if (team.view.state !== "member" || team.view.documentMode === "separate_parts") return true;
  const shared = await call("student.work-team-document.get", { params: { assignmentId }, query: undefined, body: undefined });
  return shared.ok && shared.body.state === "ready" && shared.body.documentId.toLowerCase() === documentId.toLowerCase();
}

/** The student's own submitted slides; without `start` the route starts no work. Only the exact submitted revision counts. */
async function readOpenedSlides(assignmentId: string, documentId: string, revision: number): Promise<Loaded> {
  if (!await mayOpenSubmitted(assignmentId, documentId)) return UNAVAILABLE;
  const answer = await createApi({ protocol: "1" })("evidence.open.post", { params: undefined, query: undefined, body: { assignmentId } });
  if (!answer.ok) return UNAVAILABLE;
  const work = answer.body;
  if (work.workKind !== "slides" || !work.submitted || work.currentRevision !== revision
    || work.documentId.toLowerCase() !== documentId.toLowerCase()) return UNAVAILABLE;
  const bytes = Uint8Array.from(atob(work.document), (c) => c.charCodeAt(0));
  return slidesOf(revision, new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

/** The submitted revision by the kind of the work: slides have no text nodes, so they are read by their own schema. */
async function readLoaded(documentId: string, revision: number, slidesOfAssignment: string | undefined): Promise<Loaded> {
  try {
    const answer = await createApi()("work.version.get", { params: { documentId, revision: String(revision) }, query: {}, body: undefined });
    if (!answer.ok && answer.status === 503 && slidesOfAssignment !== undefined) return await readOpenedSlides(slidesOfAssignment, documentId, revision);
    if (!answer.ok || !("document" in answer.body)) return UNAVAILABLE;
    if (answer.body.documentKind === "slides") return await slidesOf(revision, answer.body.document);
    const raw: unknown = JSON.parse(answer.body.document);
    const blocks = submittedBlocksOf(raw);
    return blocks === null ? UNAVAILABLE : { kind: "text", blocks, editor: submittedEditorContent(raw) };
  } catch {
    return UNAVAILABLE;
  }
}

/** The blocks of one submitted revision, or null when it cannot be read as a text. */
export async function readSubmittedBlocks(documentId: string, revision: number): Promise<readonly SubmittedBlock[] | null> {
  const loaded = await readLoaded(documentId, revision, undefined);
  return loaded.kind === "text" ? loaded.blocks : null;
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
function levelStyle(b: SubmittedBlock): { "data-level"?: number; style?: { marginInlineStart?: string; listStyleType?: string } } {
  if (b.bullet) return {
    ...(b.listLevel && { "data-level": b.listLevel }),
    style: { ...(b.listLevel && { marginInlineStart: `${b.listLevel * 1.5}em` }), listStyleType: `"${cssSign(b.bullet)} "` },
  };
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

/** How the read of the submission's style ended; "failed" is also a style this app does not know, shown in the default one. */
export type StyleOutcome = "ready" | "failed" | "signedOut";

const UNNAMED: InstitutionStyleRead = { kind: "error" };

/**
 * D-332: the style the work was submitted in; `null` while it is read. A submission the caller cannot name has no known
 * style: it is shown in the default one and told as failed, never silently in the institution's current style.
 */
function useSubmissionStyle(assignmentId: string | undefined, submissionId: string | undefined, onStyle: ((outcome: StyleOutcome) => void) | undefined): { readonly style: EffectiveStyle | null; readonly failed: boolean; readonly newerPrint: boolean } {
  const named = assignmentId !== undefined && submissionId !== undefined;
  const [state, setState] = useState<{ readonly of: string; readonly read: InstitutionStyleRead; readonly newerPrint: boolean } | null>(null);
  useEffect(() => {
    if (assignmentId === undefined || submissionId === undefined) { onStyle?.("failed"); return; }
    let live = true;
    void readStudentSubmissionStyle(createApi(), assignmentId, submissionId).then((style) => {
      if (!live) return;
      const read: InstitutionStyleRead = style.kind === "ready" ? institutionStyleOf(style.citationStyle) : { kind: "error" };
      setState({ of: submissionId, read, newerPrint: unknownPrint(style) });
      onStyle?.(style.kind === "signedOut" ? "signedOut" : unknownStyle(read) ? "failed" : "ready");
    });
    return () => { live = false; };
  }, [assignmentId, submissionId, onStyle]);
  // One object per read: the labels are drawn again whenever the style they get changes.
  const read = !named ? UNNAMED : state !== null && state.of === submissionId ? state.read : null;
  const newerPrint = read !== null && state !== null && state.of === submissionId && state.newerPrint;
  return useMemo(() => ({ style: read && effectiveStyle(read), failed: read !== null && unknownStyle(read), newerPrint }), [read, newerPrint]);
}

const unknownStyle = (read: InstitutionStyleRead): boolean => read.kind === "error" || read.kind === "fallback";

/** The real editor with editable false; the same `manuscript` class and ProseMirror styles as the student sheet. */
function ReadOnlyEditor({ source, assignmentId, style, onEditor }: { source: SubmittedEditorContent; assignmentId?: string; style?: EffectiveStyle; onEditor?: (editor: Editor | null) => void }) {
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
      injectCSS: false, // the CSP refuses an injected inline style (DAN-489)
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
      {editor && <CitationLabels editor={editor} assignmentId={assignmentId} shown={style} />}
      {editor && <SheetLiterature editor={editor as unknown as LiteratureEditor} assignmentId={assignmentId} shown={style} readOnly />}
    </>
  );
}

export function SubmittedWork({ documentId, revision, assignmentId, submissionId, slides = false, showToolbar = true, onEditor, onWordCount, onBlocks, onStyle }: {
  documentId: string | undefined;
  revision: number | undefined;
  assignmentId?: string;
  /** The submission shown; its citations and literature keep the style of the moment it was submitted. */
  submissionId?: string;
  /** The assignment asks for slides. */
  slides?: boolean;
  /** The shared workspace already supplies the locked toolbar. */
  showToolbar?: boolean;
  onEditor?: (editor: Editor | null) => void;
  /** Count the immutable snapshot, including the plain-renderer fallback. */
  onWordCount?: (words: number | null) => void;
  /** The blocks of the text shown, or null when it could not be read. */
  onBlocks?: (blocks: readonly SubmittedBlock[] | null) => void;
  /** Keep it stable; it is told once for every submission read. Without it the notice of an unknown style stands above the text. */
  onStyle?: (outcome: StyleOutcome) => void;
}) {
  const [loaded, setLoaded] = useState<Shown>(documentId === undefined || revision === undefined ? { kind: "unavailable" } : { kind: "loading" });
  useEffect(() => {
    if (documentId === undefined || revision === undefined) { setLoaded(UNAVAILABLE); return; }
    let live = true;
    void readLoaded(documentId, revision, slides ? assignmentId : undefined).then((next) => {
      if (live) setLoaded(next);
    });
    return () => { live = false; };
  }, [documentId, revision, assignmentId, slides]);

  const { style, failed, newerPrint } = useSubmissionStyle(assignmentId, submissionId, onStyle);
  // The text waits for its style, so no citation is shown in another one first.
  const shown: Shown = loaded.kind === "text" && style === null ? { kind: "loading" } : loaded;
  const words = shown.kind === "text" ? wordsOf(shown.blocks) : null;
  useEffect(() => { onWordCount?.(words); }, [onWordCount, words]);
  const read = shown.kind === "text" ? shown.blocks : null;
  useEffect(() => { if (shown.kind !== "loading") onBlocks?.(read); }, [onBlocks, read, shown.kind]);
  return (
    <div data-submitted-work="">
      {showToolbar && shown.kind !== "slides" && <div role="toolbar" aria-label={t.bar} data-submitted-bar="">
        {t.tools.map((label) => <button key={label} type="button" disabled aria-label={label} title={label}>{label}</button>)}
        <span>{t.barNote}</span>
        {words !== null && <span> {t.words.replace("{count}", String(words))}</span>}
      </div>}
      {shown.kind === "loading" && <p role="status">{t.loading}</p>}
      {shown.kind === "unavailable" && <p role="status">{t.unavailable}</p>}
      {shown.kind === "slides" && <SubmittedSlides document={shown.document} />}
      {shown.kind === "text" && failed && onStyle === undefined && <p role="status">{submissionStyleHr.failed}</p>}
      {shown.kind === "text" && newerPrint && <p role="status">{submissionStyleHr.unknownPrint}</p>}
      {shown.kind === "text" && (shown.editor
        ? <ReadOnlyEditor source={shown.editor} assignmentId={assignmentId} style={style ?? undefined} onEditor={onEditor} />
        : (
          <article aria-label={t.text} data-submitted-text="" tabIndex={0}>
            <Blocks blocks={shown.blocks} />
          </article>
        ))}
    </div>
  );
}
