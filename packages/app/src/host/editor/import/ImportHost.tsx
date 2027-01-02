"use client";

// ED-20 (NF2-P19, WEB-1801): "Uvezi tekst iz datoteke". The file goes to the
// server through the client's previewImport, the student reads the preview,
// and only "Potvrdi uvoz" (confirmImport) puts the text
// at the end of the work. It opens only while the work can be edited.
import { useEffect, useRef, useState } from "react";
import type { Content } from "@tiptap/core";
import { Button, FileInput } from "@ductura/ui";

import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { collectDocxImages, confirmImport, prepareDocxImport, previewImport, reviewDocxImport, type DocxReview, type ImportPreview } from "../../../../../../src/client/import.ts";
import { OglButton, OglFoot, OglModal } from "../../../../../../src/components/editor/ogl-modal/OglModal.tsx";
import { useDialogRequest } from "../../../../../../src/components/editor/commands/dialog-request.ts";

import { announceImportConfirmed } from "../../shared/document-history/import-confirmed-event";
import { afterConfirm, afterNotebook, afterPreview, carriedFormatting, lostFormatting, notebookContent, notSaved, START, summarizeDocxReview, type ImportState } from "./import-model";
import { ipynbHr } from "./ipynb/messages.hr";
import { IPYNB_MAX_BYTES } from "./ipynb/parse";
import { importHostHr as t } from "./messages.hr";
import { CloudVersions } from "./CloudVersions";
import styles from "./Import.module.css";
import { insertStyled } from "./insert-styled";
import { useImportPoint } from "./import-point";
import { importPointHr } from "./import-point.messages.hr";
import { insertImported } from "./insert-imported";
import { heldContent, notHeld, wholeComments, wholeContent } from "./whole-import";
import { paragraphStylesOf } from "../../../../../editor-core/src/editor/paragraph-styles";
import { takesCitations, useWordCitations, WordCitations } from "./WordCitations";
import { wordCitationsHr } from "./word-citations.messages.hr";
import { insertedNodeIds, saveWordComments } from "../comments/word-comments-store";
import { lazyDialog } from "../../lazy-part";
import { captureStudioTarget } from "./studio-insert";
import { isStudioFile } from "./studio-selection";
import { studioHr } from "./studio-messages.hr";

const StudioImport = lazyDialog(() => import("./StudioImport").then((m) => m.StudioImport));

/** The file as text; null when it cannot be read. (jsdom's File has no `text()`, so FileReader is the fallback.) */
const readText = (file: Blob): Promise<string | null> =>
  typeof file.text === "function" ? file.text().catch(() => null) : new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsText(file);
  });

const STARTS_SHOWN = 5;

/** Name on the left, value on the right; the space between them is for a screen reader. */
const Row = ({ name, value, className }: { name: string; value: string | number; className?: string }) => <li className={className}>{name} <span>{value.toLocaleString("hr-HR")}</span></li>;

/** `undefined` while the review is being read, `null` when it could not be. */
function DocxReviewSummary({ review, part, whole }: { review: DocxReview | null | undefined; part: "lost" | "present"; whole: boolean }) {
  const labels = t.docxReview;
  if (!review) return part === "present" ? null : <p>{review === null ? labels.unavailable : labels.loading} {whole ? labels.wholeUnknown : labels.notSavedUnknown} {wordCitationsHr.unknown}</p>;

  const { present, omitted: left, lists } = summarizeDocxReview(review);
  // The review stores no picture and so counts each as left out; the import of the whole file stores them.
  const omitted = whole ? left.filter(({ omittedKind }) => omittedKind !== "image") : left;
  const { symbols, hidden, formats } = lostFormatting([...review.formattingOmitted ?? [], ...(whole ? notHeld : carriedFormatting)(review.content)]);
  const elements = (Object.keys(present) as (keyof typeof present)[]).filter((kind) => present[kind] > 0);
  if (part === "present") return (
    <>
      <h3>{labels.present}</h3>
      {elements.length === 0 ? <p>{labels.noSpecialElements}</p> : (
        <ul className={styles.rows}>{elements.map((kind) => <Row key={kind} name={labels.names[kind]} value={present[kind]} />)}
          {lists.levels > 1 && <Row name={labels.levels} value={lists.levels} />}
          {lists.styles.length > 0 && <Row name={labels.styles} value={lists.styles.map((style) => labels.styleNames[style]).join(", ")} />}
          {lists.starts.length > 0 && <Row name={labels.starts} value={labels.startsShown(lists.starts.slice(0, STARTS_SHOWN), lists.starts.length - STARTS_SHOWN)} />}
        </ul>
      )}
    </>
  );
  return (
    <>
      <h3>{labels.omitted}</h3>
      {omitted.length + symbols + hidden + formats.length === 0 ? <p>{labels.noOmissions}</p> : (
        <ul className={styles.rows}>{omitted.map(({ omittedKind, count }) => <Row key={omittedKind} name={labels.omittedNames[omittedKind]} value={count} />)}
          {symbols > 0 && <Row name={labels.lostSymbols} value={symbols} />}
          {hidden > 0 && <Row name={labels.shownHidden} value={hidden} />}
          {formats.length > 0 && <Row className={styles.listed} name={labels.lostFormats} value={labels.lostFormatsShown(formats)} />}
        </ul>
      )}
      <p className={styles.apart}>{whole ? labels.whole : labels.notSaved(notSaved(review).map((kind) => labels.notSavedNames[kind]))}</p>
    </>
  );
}

// ED-POB-36: the text preview and the detailed review read the same file. Never add their counts.
function DocxTraces({ traces, review }: { traces: DocxReview["traces"]; review: DocxReview | null | undefined }) {
  const labels = t.docxReview;
  const rows = (["comment", "deletion", "insertion"] as const).flatMap(kind => {
    if (kind === "comment" && review?.omitted.some(item => item.omittedKind === "comment")) return [];
    const trace = traces?.find(item => item.traceKind === kind) ?? review?.traces?.find(item => item.traceKind === kind);
    return trace ? [<Row key={kind} name={labels.traceNames[kind]} value={trace.count} />] : [];
  });
  return rows.length ? <>
    <h3>{labels.traces}</h3>
    <ul className={styles.rows}>{rows}</ul>
    <p>{labels.traceNote}</p>
  </> : null;
}

type Api = NonNullable<Parameters<typeof previewImport>[2]>;
type Props = { documentId: string; studentId?: string; assignmentId?: string; api?: Api };

export function ImportHost({ documentId, studentId, assignmentId, api: client }: Props) {
  const editor = useLocalEditor();
  const point = useImportPoint(documentId, client);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ImportState>(START);
  /** The detailed review and the import it is of; an import it was never asked for (a cloud version) has none. */
  const [source,remember]=useState<{id:string;file:File}>();
  const [review, setReview] = useState<{ importId: string; found: DocxReview | null | undefined } | null>(null);
  const [done, setDone] = useState("");
  const [studio, setStudio] = useState<{ file?: File } | null>(null);
  const [target, setTarget] = useState<ReturnType<typeof captureStudioTarget> | null>(null);
  const input = useRef<HTMLInputElement>(null);
  /** Id of the latest request; an answer to an older one is ignored. */
  const latest = useRef(0);
  useEffect(() => () => { latest.current += 1; }, [documentId, editor]);
  const preview = state.step === "preview" || state.step === "confirming" ? state.preview : null;
  const currentReview = preview && review?.importId === preview.importId ? review.found : null;
  /** The import the server could not prepare whole, which then enters as text. */
  const [textOnly, setTextOnly] = useState("");
  const wholeFile = preview?.format === "docx" && source?.id === preview.importId && textOnly !== preview.importId
    && takesCitations(editor) && (!currentReview || currentReview.whole === true) ? source.file : undefined;
  const citations = useWordCitations({ editor, assignmentId, client, preview, review: currentReview, whole: wholeFile !== undefined });
  const writable = documentId !== "" && !!editor && !editor.isDestroyed && editor.isEditable;
  // ED-60: opened from the view menu (dialog-request), as in the prototype; nothing is drawn under the shell.
  useDialogRequest("import", () => {
    if (open || !editor) return;
    setTarget(captureStudioTarget(editor));
    setDone("");
    setOpen(true);
  }, writable);

  if (!writable || !editor) return null;

  const close = () => { latest.current += 1; remember(undefined); setOpen(false); setState(START); setStudio(null); setTarget(null); };
  const enterStudio = (file?: File) => { latest.current += 1; setStudio({ file }); };
  const run = async () => {
    const file = input.current?.files?.[0];
    if (!file) return setState({ step: "choose", error: t.noFile });
    if (isStudioFile(file.name)) return enterStudio(file);
    if (typeof navigator !== "undefined" && navigator.onLine === false) return setState({ step: "choose", error: t.offline });
    const mine = ++latest.current;
    setState({ step: "reading" });
    if (/\.ipynb$/i.test(file.name)) {
      // A notebook is read here, as text, and is never run; there is no server call for it.
      const text = file.size > IPYNB_MAX_BYTES ? "" : await readText(file);
      if (mine !== latest.current) return;
      return setState(text === null ? { step: "choose", error: ipynbHr.refused.unreadable } : file.size > IPYNB_MAX_BYTES ? { step: "choose", error: ipynbHr.refused.tooLarge } : afterNotebook(file.name, text));
    }
    const result = await previewImport(documentId, file, client);
    if (mine !== latest.current) return;
    setState(afterPreview(result));
    if (result.kind === "preview" && result.preview.format === "docx") {
      const { importId } = result.preview;
      remember({id:importId,file});
      setReview({ importId, found: undefined });
      // Kept apart from the preview, so a confirmation started meanwhile and refused does not lose it.
      const found = await reviewDocxImport(documentId, file, client) ?? null;
      setReview((current) => current?.importId === importId ? { importId, found } : current);
    }
  };
  const confirm = async () => {
    if (state.step !== "preview") return;
    const pending: ImportState = { step: "confirming", preview: state.preview };
    const mine = ++latest.current;
    setState(pending);
    const stopped = await point(() => mine === latest.current);
    if (mine !== latest.current) return;
    if (stopped) return setState({ step: "preview", preview: state.preview, error: stopped });
    if (editor.isDestroyed || !editor.isEditable) return setState({ ...state, error: importPointHr.readOnly });
    // A native undo can still change the document behind the modal after the checkpoint.
    const checkpointDoc = editor.state.doc;
    if (wholeFile) return confirmWhole(wholeFile, state.preview, checkpointDoc, mine);
    const text = await citations.prepare(checkpointDoc, () => mine === latest.current);
    if (mine !== latest.current) return;
    if ("error" in text) return setState({ step: "preview", preview: state.preview, error: text.error });
    const result = await confirmImport(documentId, state.preview, client);
    if (mine !== latest.current) return;
    const next = afterConfirm(pending, result);
    if (next.step === "done") {
      if (editor.isDestroyed || !editor.isEditable || editor.state.doc !== checkpointDoc || !insertStyled(editor, text, state.preview.blocks, currentReview?.content)) {
        return setState({ ...state, error: importPointHr.notInserted });
      }
      const kept = saveWordComments(documentId, state.preview, state.preview.comments ? insertedNodeIds(checkpointDoc, editor.state.doc, state.preview.blocks.length) : []);
      const note = !kept ? t.commentsNotKept : state.preview.comments?.length ? t.commentsKept : "";
      return finish([t.done(next.words), text.citations > 0 && wordCitationsHr.done(text.citations), note, state.preview.format === "pdf" && t.pdfDone]);
    }
    setState(next);
  };

  /** ED-POB-62: the server prepares the whole file, and only that import is confirmed and inserted. Nothing enters as text alone without a new confirmation. */
  const confirmWhole = async (file: File, shown: ImportPreview, checkpointDoc: typeof editor.state.doc, mine: number) => {
    const back = (error: string) => setState({ step: "preview", preview: shown, error });
    const prepared = await prepareDocxImport(documentId, file, citations.carry, client);
    if (mine !== latest.current) return;
    if (prepared.kind === "refused") return back(t.refused[prepared.reason]);
    const whole = "whole" in prepared ? prepared.whole : null;
    const held = whole && heldContent(whole.content);
    if (!whole || !held) {
      if (prepared.kind !== "missing" && prepared.kind !== "prepared") return back(t[prepared.kind]);
      setTextOnly(shown.importId);
      return back(t.docxReview.textOnly);
    }
    const settled = await citations.prepareWhole(checkpointDoc, () => mine === latest.current, held);
    if (mine !== latest.current) return;
    if ("error" in settled) return back(settled.error);
    const { importId, manifestSha256, omitted, comments } = whole;
    const result = await confirmImport(documentId, { importId, manifestSha256 }, client);
    if (mine !== latest.current) return;
    const next = afterConfirm({ step: "confirming", preview: shown }, result);
    if (next.step !== "done") return setState(next);
    const { content, paragraphStyles } = wholeContent(held, settled.target, paragraphStylesOf(checkpointDoc));
    if (editor.isDestroyed || !editor.isEditable || editor.state.doc !== checkpointDoc || !insertImported(editor, content as Content, settled.sources, paragraphStyles)) {
      return back(importPointHr.notInserted);
    }
    const placed = wholeComments(comments, held);
    const kept = saveWordComments(documentId, { ...shown, importId, comments: placed }, insertedNodeIds(checkpointDoc, editor.state.doc, content.length));
    const images = omitted.find(({ omittedKind }) => omittedKind === "image")?.count ?? 0;
    finish([t.done(next.words), settled.citations > 0 && wordCitationsHr.done(settled.citations), images > 0 && t.imagesLost(images),
      !kept ? t.commentsNotKept : placed.length > 0 && t.commentsKept]);
  };
  const finish = (said: (string | false)[]) => {
    setDone(said.filter(Boolean).join(" "));
    announceImportConfirmed(documentId);
    remember(undefined); setOpen(false);
    setState(START);
  };

  const confirmNotebook = async () => {
    if (state.step !== "notebook") return;
    // The text carries the `imported` mark and code needs `codeBlock`; both exist only in the v4 schema.
    const schema = (editor as { schema?: { nodes?: Record<string, unknown>; marks?: Record<string, unknown> } }).schema;
    const needsCode = state.blocks.some((block) => block.type === "codeBlock");
    if (!schema?.marks?.imported || (needsCode && !schema.nodes?.codeBlock)) return setState({ ...state, error: ipynbHr.refused.noCodeBlocks });
    const mine = ++latest.current;
    setState({ ...state, error: "", busy: true });
    const stopped = await point(() => mine === latest.current);
    if (mine !== latest.current) return;
    if (stopped) return setState({ ...state, error: stopped });
    if (editor.isDestroyed || !editor.isEditable || !insertImported(editor, notebookContent(state.blocks))) return setState({ ...state, error: ipynbHr.refused.insertFailed });
    setDone(ipynbHr.done(state.blocks.length, state.discarded));
    remember(undefined); setOpen(false);
    setState(START);
  };

  const error = "error" in state ? state.error ?? "" : "";
  const actions = state.step === "notebook"
    ? <>
      <OglButton kind="quiet" onClick={close}>{t.cancel}</OglButton>
      <OglButton kind="primary" disabled={state.busy} onClick={() => void confirmNotebook()}>{state.busy ? t.confirming : t.confirm}</OglButton>
    </>
    : preview
    ? <>
      <OglButton kind="quiet" onClick={close}>{t.cancel}</OglButton>
      <OglButton kind="primary" disabled={state.step === "confirming"} onClick={() => void confirm()}>
        {state.step === "confirming" ? t.confirming : t.confirm}
      </OglButton>
    </>
    : state.step === "reading"
      ? <OglButton kind="quiet" onClick={close}>{t.cancel}</OglButton>
      : <OglButton kind="primary" onClick={() => void run()}>{t.run}</OglButton>;
  return (
    <>
      <span role="status" className="sr-only">{done}</span>
      {open && studio && target ? (
        <StudioImport studentId={studentId} editor={editor} target={target} documentId={documentId} assignmentId={assignmentId}
          client={client} initialFile={studio.file} onClose={close} onDone={(message) => {
            setDone(message);
            close();
          }} />
      ) : open && (
        <OglModal title={t.title} closeLabel={t.close} onClose={close} error={null}>
          <div className={styles.stack}>
          {state.step === "notebook" ? <>
            <p>{t.note}</p>
            <section aria-labelledby="uvoz-pregled" data-import-preview="">
              <h3 id="uvoz-pregled">{t.previewHeading}</h3>
              <p>{ipynbHr.previewMeta(state.fileName, state.blocks.length)}</p>
              {state.discarded > 0 && <p>{ipynbHr.discarded(state.discarded)}</p>}
              <div tabIndex={0} role="region" aria-label={t.previewHeading}>
                {state.blocks.map((block, index) => block.type === "codeBlock"
                  ? <pre key={index}>{block.caption ? `${block.caption}\n` : ""}{block.text}</pre>
                  : <p key={index}>{block.text}</p>)}
              </div>
            </section>
            <p role="status">{t.waiting}</p>
            <p>{importPointHr.note}</p>
          </> : preview ? <>
            <section aria-labelledby="uvoz-pregled" data-import-preview="">
              <h3 id="uvoz-pregled">{t.previewHeading}</h3>
              <p>{t.previewMeta(preview.fileName ?? preview.format.toUpperCase(), preview.words)}</p>
              {preview.format === "pdf" && <p>{t.pdfReconstruction}</p>}
              {!wholeFile && source?.id===preview.importId && review?.found && review.found.omitted.some(o=>o.omittedKind==="image" && o.count>0) && <StoredImages key={preview.importId} documentId={documentId} file={source.file} client={client} />}
              <h3 id="uvoz-tekst">{t.textHeading}</h3>
              <div className={styles.text} tabIndex={0} role="region" aria-labelledby="uvoz-tekst">
                {preview.blocks.map((block, index) => <p key={index}>{block.children.map((child) => child.text).join("")}</p>)}
              </div>
              {preview.format === "docx" && <>
                <WordCitations view={citations.view} disabled={state.step === "confirming"} />
                <DocxReviewSummary part="lost" review={currentReview} whole={wholeFile !== undefined} />
                <DocxTraces traces={preview.traces} review={currentReview} />
              </>}
            </section>
            <p role="status">{t.waiting}</p>
            <details>
              <summary>{t.more}</summary>
              {preview.format === "docx" && <DocxReviewSummary part="present" review={currentReview} whole={wholeFile !== undefined} />}
              <p>{t.note}</p>
              <p>{importPointHr.note}</p>
            </details>
          </> : state.step === "reading" ? <p role="status">{t.reading}</p> : <>
            <div className={styles.field}>
              <label htmlFor="uvoz-datoteka">{t.file}</label>
              <FileInput ref={input} id="uvoz-datoteka" accept=".docx,.pdf,.ipynb,.ductura" aria-describedby="uvoz-greska" />
            </div>
            <p>{ipynbHr.hint}</p>
            <details><summary>{t.more}</summary><p>{t.note}</p></details>
            <Button tone="quiet" onClick={() => enterStudio()}>{studioHr.title}</Button>
            <CloudVersions documentId={documentId} call={client} onPreview={(next) => setState({ step: "preview", preview: next })} />
          </>}
          <p id="uvoz-greska" role="alert">{error}</p>
          </div>
          <OglFoot stays>{actions}</OglFoot>
        </OglModal>
      )}
    </>
  );
}

function StoredImages({documentId,file,client}:{documentId:string;file:File;client?:Api}) {
  const [message,set]=useState("");
  async function save(){
    set("Spremanje slika…");
    try {
      const result=await collectDocxImages(documentId,file,client);
      set("Spremljeno slika u privitke: "+result.images+". Stavki popisa u dokumentu: "+result.items+".");
    } catch { set("Spremanje nije potvrđeno. Provjerite privitke prije novog pokušaja."); }
  }
  return <div><p>Slike se spremaju u privitke rada i ako kasnije odustanete od uvoza teksta.</p>
    {message?<p role="status">{message}</p>:<Button tone="quiet" onClick={()=>void save()}>Spremi slike u privitke</Button>}</div>;
}
