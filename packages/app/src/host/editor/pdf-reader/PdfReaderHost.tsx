"use client";

import { Button, Details, Select, TextField } from "@ductura/ui";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from "react";
import {
  createSourceAnnotation, deleteSourceAnnotation, readSourceAnnotations, type SourceAnnotation,
} from "@/client/source-annotations";
import { createSourceNote } from "@/client/source-notebook";
import type { useLocalEditor } from "@/components/editor/LocalDocument";
import { requestPanel } from "@/components/editor/layout-prefs/open-panel";
import { liveDeps } from "@/components/editor/sources/proofs/proofs-deps";
import type { PdfPage, PdfPages } from "@/components/editor/sources/proofs/pdf-pages";
import type { ProofSource } from "@/components/editor/sources/proofs/proof-sources";
import { insertNotebookCitation } from "../source-notebook/notebook";
import { announceNotesChanged } from "./notes-changed";
import { onPdfOpenRequest, type PdfOpenRequest } from "./open-request";
import { layerText, pieces, placed } from "./marks";
import { pdfReaderHr as t } from "./messages.hr";
import { acceptPdf, checkPage, checkSelection, layerBox, needsSpaceBetween, noteDraft } from "./reader-model";
import styles from "./PdfReader.module.css";

/** The page is drawn at this scale (pdf-pages.ts RENDER_SCALE); the canvas is shown at 1/scale of its pixels. */
const SCALE = 2;
type Opener = (bytes: ArrayBuffer) => Promise<PdfPages>;
// pdf.js is loaded only when a PDF is picked (proofs-deps.ts); the document id is not used to open a file.
const openWithPdfJs: Opener = (bytes) => liveDeps("").openPdf(bytes);

type Props = {
  documentId: string;
  editor: NonNullable<ReturnType<typeof useLocalEditor>>;
  sources: readonly ProofSource[];
  canInsert: boolean;
  /** The PDF library, replaced in tests. */
  open?: Opener;
};

/** The words picked on a page, kept while the reader writes the note: a click into a field drops the selection. */
type Picked = { n: number; textStart: number; textEnd: number; text: string };

/**
 * What the live selection says about the picked words: a pick wholly inside the layer replaces them, a click on the
 * page or other text picked drops them (null), and a caret somewhere else leaves them as they are (undefined).
 */
function readPick(box: HTMLElement, n: number): Picked | null | undefined {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return undefined;
  const inside = Array.from({ length: sel.rangeCount }, (_, i) => sel.getRangeAt(i))
    .every((r) => box.contains(r.startContainer) && box.contains(r.endContainer));
  if (!inside) return !sel.isCollapsed && sel.toString().trim() ? null : undefined;
  if (sel.isCollapsed) return null;
  const before = document.createRange();
  const first = sel.getRangeAt(0), last = sel.getRangeAt(sel.rangeCount - 1);
  before.selectNodeContents(box);
  before.setEnd(first.startContainer, first.startOffset);
  const textStart = before.toString().length;
  before.setEnd(last.endContainer, last.endOffset);
  const textEnd = before.toString().length;
  // Cut from the text of the layer and not from the selection itself: Chromium leaves out the space between two
  // absolutely placed runs, and the words would then not be found at their place again.
  return { n, textStart, textEnd, text: (box.textContent ?? "").slice(textStart, textEnd) };
}

type Message = "saved" | "inserted" | "savedNotInserted" | "saveFailed" | "invalid" | "signedOut" | "nothingSelected"
  | "tooLong" | "invalidText" | "needSource" | "invalidPage" | "markFailed" | "unmarkFailed" | null;

export function PdfReaderHost({ supported, ...props }: Props & { supported: boolean }) {
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState<PdfOpenRequest | null>(null);
  // N6: a hit of the search of the sources opens its page here.
  useEffect(() => onPdfOpenRequest((request) => { setAsked(request); setOpen(true); }), []);
  return <Details summary={t.title} open={open}
    onToggle={(event) => { setOpen(event.currentTarget.open); if (!event.currentTarget.open) setAsked(null); }}>
    {open && (!supported ? <p>{t.unavailable}</p>
      : props.sources.length === 0 ? <p>{t.noSources}</p>
      : <Reader {...props} asked={asked} />)}
  </Details>;
}

/** `start` opens the reader straight on that page of the PDF (E11: from a citation). */
type AttachedProps = { file: File; source: ProofSource; open?: Opener; start?: number };

export function AttachedPdfReader(props: AttachedProps) {
  const [opened, setOpened] = useState<{ file: File; sourceId: string } | null>(
    props.start === undefined ? null : { file: props.file, sourceId: props.source.id });
  const expanded = opened?.file === props.file && opened.sourceId === props.source.id;
  if (opened && !expanded) setOpened(null);
  return <Details summary={t.attachedTitle} open={expanded}
    onToggle={(event) => setOpened(event.currentTarget.open ? { file: props.file, sourceId: props.source.id } : null)}>
    {expanded && <Reader {...props} onClose={() => setOpened(null)} />}
  </Details>;
}

type ReaderProps = (Props & { asked: PdfOpenRequest | null }) | (AttachedProps & { onClose: () => void });

function Reader(props: ReaderProps) {
  const { open = openWithPdfJs } = props;
  const attached = "file" in props;
  const file = attached ? props.file : null;
  const asked = attached ? null : props.asked;
  const sources = attached ? [props.source] : props.sources;
  const [pdf, setPdf] = useState<PdfPages | null>(null);
  const [state, setState] = useState<"idle" | "opening" | "failed" | "notPdf" | "tooBig">("idle");
  const [n, setN] = useState(1);
  const [shown, setShown] = useState<{ n: number; page: PdfPage } | null>(null);
  const [pageFailed, setPageFailed] = useState(false);
  const [sourceId, setSourceId] = useState(sources.length === 1 ? sources[0]!.id : "");
  const [citePage, setCitePage] = useState("1");
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState<Picked | null>(null);
  /** The marks of one source; `list` is null when they could not be read. */
  const [marks, setMarks] = useState<{ sourceId: string; list: readonly SourceAnnotation[] | null } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const pdfRef = useRef<PdfPages | null>(null);
  const request = useRef(0);
  const content = useRef<HTMLDivElement>(null);
  /** The file that is open, as the search names it. */
  const openKey = useRef<string | null>(null);

  useEffect(() => () => { request.current += 1; void pdfRef.current?.close(); }, []);

  useEffect(() => {
    if (!pdf) return;
    let stale = false;
    setPageFailed(false);
    pdf.page(n).then((page) => { if (!stale) setShown({ n, page }); }, () => { if (!stale) { setShown(null); setPageFailed(true); } });
    return () => { stale = true; };
  }, [pdf, n]);

  useEffect(() => {
    if (attached) return;
    const follow = () => {
      const next = layer.current && readPick(layer.current, n);
      if (next !== undefined) setPicked(next);
    };
    document.addEventListener("selectionchange", follow);
    return () => document.removeEventListener("selectionchange", follow);
  }, [attached, n]);

  const markedDocument = "file" in props ? null : props.documentId;
  const reading = pdf !== null;
  useEffect(() => {
    if (!markedDocument || !sourceId || !reading) return;
    let stale = false;
    void readSourceAnnotations(markedDocument, sourceId).then((list) => { if (!stale) setMarks({ sourceId, list }); });
    return () => { stale = true; };
  }, [markedDocument, sourceId, reading]);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !shown) return;
    const { picture } = shown.page;
    el.width = picture.width;
    el.height = picture.height;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const all = { x: 0, y: 0, width: picture.width, height: picture.height };
    picture.draw(ctx, all, all);
  }, [shown]);

  // The PDF's font is not the interface font: stretch each run to the width the PDF gives it, so a drag over the
  // visible words selects those words (the same idea as pdf.js's own text layer).
  useLayoutEffect(() => {
    const box = layer.current;
    if (!box || !shown) return;
    for (const span of Array.from(box.querySelectorAll<HTMLElement>("span[data-width]"))) {
      const target = Number(span.dataset.width);
      const natural = span.offsetWidth;
      span.style.transformOrigin = "0 0";
      span.style.transform = natural > 0 && target > 0 ? `scaleX(${target / natural})` : "";
    }
  }, [shown]);

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) await load(file, 1, null);
  };

  const load = async (file: File, start: number, key: string | null) => {
    const verdict = acceptPdf(file);
    if (verdict !== "ok") return setState(verdict);
    const mine = ++request.current;
    setState("opening");
    setMessage(null);
    try {
      const bytes = await file.arrayBuffer();
      if (attached && mine !== request.current) return;
      const next = await open(bytes);
      // A later pick, a closed PDF or an unmounted reader made this result stale: close it, keep the current one.
      if (mine !== request.current) { void next.close(); return; }
      await pdfRef.current?.close();
      // Closing the old PDF takes a moment; the reader may have been closed or unmounted meanwhile.
      if (mine !== request.current) { void next.close(); return; }
      pdfRef.current = next;
      openKey.current = key;
      const first = Math.min(next.count, Math.max(1, start));
      setPdf(next);
      setPicked(null);
      setShown(null);
      setN(first);
      setCitePage(String(first));
      setState("idle");
    } catch {
      if (mine === request.current) setState("failed");
    }
  };

  const go = (to: number) => {
    if (!pdf) return;
    const next = Math.min(pdf.count, Math.max(1, Math.trunc(to) || 1));
    // Same page: the [pdf, n] effect will not rerun, so keep the rendered page instead of blanking it.
    if (next !== n) { setN(next); setShown(null); }
    window.getSelection()?.removeAllRanges();
    setPicked(null);
    setCitePage(String(next));
    setMessage(null);
  };
  useEffect(() => {
    if (file) { void load(file, (attached && props.start) || 1, null); return; }
    if (!asked) return;
    content.current?.scrollIntoView?.({ block: "nearest" });
    content.current?.focus({ preventScroll: true });
    if (pdfRef.current && openKey.current === asked.key) go(asked.page);
    else void load(asked.file, asked.page, asked.key);
    // Only a new request moves the reader; `go` and `load` change with every render.
  }, [asked, file]);

  const close = () => { request.current += 1; openKey.current = null; setState("idle"); void pdfRef.current?.close(); pdfRef.current = null; setPdf(null); setShown(null); setMessage(null); };

  const save = async (insert: boolean) => {
    if (attached || busy || !current) return;
    const { documentId, editor, canInsert } = props;
    // The live selection when there still is one, else the words picked before a field took it.
    const live = layer.current ? readPick(layer.current, n) : undefined;
    const pick = live !== undefined ? live : picked?.n === n ? picked : null;
    const textStart = pick?.textStart ?? 0, textEnd = pick?.textEnd ?? 0;
    const quote = checkSelection(pick?.text ?? "");
    if (quote.kind !== "ready") return setMessage(quote.kind === "empty" ? "nothingSelected" : quote.kind);
    if (!sourceId) return setMessage("needSource");
    const page = checkPage(citePage);
    if (page.kind === "invalid") return setMessage("invalidPage");
    const place = { page: n, quote: quote.quote, textStart, textEnd, note: note.trim() || null };
    setBusy(true);
    const result = await createSourceNote(documentId, sourceId, noteDraft(quote.quote, citePage, note));
    if (result.kind !== "ok") {
      setBusy(false);
      return setMessage(result.kind === "signedOut" ? "signedOut" : result.kind === "invalid" ? "invalid" : "saveFailed");
    }
    announceNotesChanged();
    const mark = await createSourceAnnotation(documentId, sourceId, place);
    setBusy(false);
    setNote("");
    // Words picked while the note was on its way stay.
    setPicked((now) => now && now.textStart === textStart && now.textEnd === textEnd ? null : now);
    if (mark) setMarks((now) => now?.sourceId === sourceId && now.list ? { sourceId, list: [...now.list, mark] } : now);
    const source = sources.find((s) => s.id === sourceId);
    const tr = insert && source && canInsert && !editor.isDestroyed && editor.isEditable
      ? insertNotebookCitation(editor.state, { ...result.note, source }) : null;
    if (tr) {
      editor.view.dispatch(tr);
      editor.commands.focus();
    }
    setMessage(!mark ? "markFailed" : !insert ? "saved" : tr ? "inserted" : "savedNotInserted");
  };

  const unmark = async (id: string) => {
    if (attached || busy) return;
    setBusy(true);
    setMessage(null);
    const removed = await deleteSourceAnnotation(props.documentId, sourceId, id);
    setBusy(false);
    if (!removed) return setMessage("unmarkFailed");
    setMarks((now) => now?.list ? { ...now, list: now.list.filter((m) => m.id !== id) } : now);
  };

  const current = shown?.n === n;
  const runs = shown?.page.runs ?? [];
  const hasText = runs.some((r) => /\p{L}/u.test(r.str));
  const loaded = !attached && marks?.sourceId === sourceId ? marks : null;
  const onPage = loaded?.list?.filter((m) => m.page === n) ?? [];
  const { text, starts } = layerText(runs);
  const coloured = placed(text, onPage);
  const noPage = checkPage(citePage).kind === "missing";

  return <div ref={content} tabIndex={-1} className={styles.content}>
    {attached ? <p>{props.source.label}</p> : <>
      <p>{t.intro}</p>
      <label className={styles.file}>
        <span>{t.pickFile}</span>
        <input type="file" accept="application/pdf,.pdf" onChange={(e) => void choose(e)} />
      </label>
    </>}
    {state === "opening" && <p role="status">{t.opening}</p>}
    {(state === "failed" || state === "notPdf" || state === "tooBig") && <p role="alert">{t[state === "failed" ? "openFailed" : state]}</p>}
    {pdf && <>
      {!attached && <Select label={t.source} placeholder={t.sourcePlaceholder} value={sourceId} busy={busy}
        options={sources.map((s) => ({ value: s.id, label: s.label }))}
        onChange={(event) => { setSourceId(event.currentTarget.value); setMessage(null); }} />}
      <div className={styles.nav}>
        <Button tone="quiet" disabled={n <= 1} onClick={() => go(n - 1)} aria-label={t.prev}>‹</Button>
        <TextField label={t.pdfPage} value={String(n)} inputMode="numeric"
          onChange={(e) => { const v = Number(e.currentTarget.value); if (Number.isFinite(v) && e.currentTarget.value !== "") go(v); }} />
        <Button tone="quiet" disabled={n >= pdf.count} onClick={() => go(n + 1)} aria-label={t.next}>›</Button>
      </div>
      <p role="status">{t.pageOf(n, pdf.count)}</p>
      {pageFailed && <p role="alert">{t.pageFailed}</p>}
      {shown && <div className={styles.scroll}><div className={styles.page} style={{ width: shown.page.picture.width / SCALE, height: shown.page.picture.height / SCALE }}>
        <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />
        <div ref={layer} className={styles.layer} data-testid="pdf-text-layer">
          {runs.map((run, i) => {
            const box = layerBox(run, SCALE);
            // PDFs often draw a space as a gap between two runs; a plain-space text node between the absolutely
            // placed spans keeps the word boundary in the selection (and so in the saved quote).
            return <Fragment key={i}>{i > 0 && needsSpaceBetween(runs[i - 1]!, run) && " "}<span className={styles.run}
              data-width={box.width}
              style={{ insetInlineStart: box.x, insetBlockStart: box.y, height: box.height, fontSize: box.height }}>
              {coloured.length === 0 ? run.str : pieces(run.str, starts[i]!, coloured).map((p, j) =>
                p.marked ? <mark key={j} className={styles.mark}>{p.text}</mark> : p.text)}
            </span></Fragment>;
          })}
        </div>
      </div></div>}
      {shown && !hasText && <p role="status">{t.scanPage}</p>}
      {attached ? <Button tone="quiet" onClick={(event) => {
        event.currentTarget.closest("details")?.querySelector<HTMLElement>(":scope > summary")?.focus();
        props.onClose();
      }}>{t.close}</Button> : <>
        <TextField label={t.citePage} value={citePage} maxLength={80} onChange={(e) => { setCitePage(e.currentTarget.value); setMessage(null); }} />
        <small>{t.citePageHint}</small>
        {noPage && <div>
          <p role="status">{t.noPage}</p>
          <Button tone="quiet" onClick={() => requestPanel("review")}>{t.openChecks}</Button>
        </div>}
        {picked?.n === n && picked.text.trim() && <p className={styles.picked}>{t.picked} <q>{picked.text}</q></p>}
        <TextField label={t.note} value={note} maxLength={4000} onChange={(e) => setNote(e.currentTarget.value)} />
        <div className={styles.actions}>
          <Button disabled={busy || !current} onClick={() => void save(false)}>{t.saveNote}</Button>
          <Button disabled={busy || !current || !props.canInsert || noPage} onClick={() => void save(true)}>{t.insertQuote}</Button>
          <Button tone="quiet" onClick={close}>{t.close}</Button>
        </div>
      </>}
    </>}
    {pdf && loaded && !loaded.list && <p role="status">{t.marksUnread}</p>}
    {pdf && onPage.length > 0 && <section aria-label={t.marks}>
      <p>{t.marks}</p>
      <ul className={styles.marks}>{onPage.map((m) => <li key={m.id}>
        <q>{m.quote}</q>
        {m.note && <p>{m.note}</p>}
        {!coloured.includes(m) && current && <small>{t.markNotFound}</small>}
        <Button tone="quiet" disabled={busy} onClick={() => void unmark(m.id)}>{t.unmark}</Button>
      </li>)}</ul>
      <small>{t.unmarkHint}</small>
    </section>}
    {message && <p role={message === "saved" || message === "inserted" ? "status" : "alert"}>{t[message]}</p>}
  </div>;
}
