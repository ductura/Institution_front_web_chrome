"use client";

import { Button, Details, SearchField } from "@ductura/ui";
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import type { ProofSource } from "@/components/editor/sources/proofs/proof-sources";
import { onNotesChanged } from "../pdf-reader/notes-changed";
import { requestPdfOpen } from "../pdf-reader/open-request";
import { acceptPdf } from "../pdf-reader/reader-model";
import { loadNotebook } from "../source-notebook/notebook";
import { SearchStrategy } from "./SearchStrategy";
import { sourceSearchHr as t } from "./messages.hr";
import { openWithPdfJs, pdfKey, readPdf, type PdfOpener } from "./read-pdf";
import { searchSources, type Hit, type PdfDoc } from "./search-model";
import { searchLibrary, type LibraryHit } from "../../../../../../src/client/api";
import { BASE_PATH } from "../../../bases";
import styles from "./SourceSearch.module.css";

type Props = {
  documentId: string;
  sources: readonly ProofSource[];
  /** The work holds a source list, so the notebook and the reader work for it. */
  supported: boolean;
  /** The PDF library, replaced in tests. */
  open?: PdfOpener;
};

export function SourceSearchHost(props: Props) {
  const [open, setOpen] = useState(false);
  // Once opened the panel stays mounted: folding it away must not drop the PDFs already read.
  const [seen, setSeen] = useState(false);
  return <Details summary={t.title} open={open}
    onToggle={(event) => { setOpen(event.currentTarget.open); if (event.currentTarget.open) setSeen(true); }}>
    {seen && <Search key={props.documentId} {...props} />}
  </Details>;
}

type Failure = { readonly kind: "openFailed" | "notPdf" | "tooBig"; readonly name: string };

function Search({ documentId, sources, supported, open = openWithPdfJs }: Props) {
  const [docs, setDocs] = useState<readonly PdfDoc[]>([]);
  const [failures, setFailures] = useState<readonly Failure[]>([]);
  const [reading, setReading] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [notes, setNotes] = useState<Awaited<ReturnType<typeof loadNotebook>> | "failed" | null>(null);
  const sourceKey = JSON.stringify(supported ? sources : []);
  const gone = useRef(false);
  const picker = useRef<HTMLInputElement>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadNotebook(documentId, JSON.parse(sourceKey) as ProofSource[], controller.signal).then(
      (result) => { if (!controller.signal.aborted) setNotes(result); },
      () => { if (!controller.signal.aborted) setNotes("failed"); },
    );
    return () => controller.abort();
  }, [documentId, sourceKey, attempt]);

  useEffect(() => onNotesChanged(() => setAttempt((n) => n + 1)), []);

  const add = (files: readonly File[]) => {
    setFailures([]);
    // One file at a time, also across two picks: pdf.js runs on the page's own thread.
    queue.current = queue.current.then(async () => {
      for (const file of files) {
        if (gone.current) return;
        const verdict = acceptPdf(file);
        if (verdict !== "ok") { setFailures((list) => [...list, { kind: verdict, name: file.name }]); continue; }
        setReading(file.name);
        try {
          const doc = await readPdf(file, open, () => gone.current);
          if (doc) setDocs((list) => [...list.filter((d) => d.key !== doc.key), doc]);
        } catch {
          setFailures((list) => [...list, { kind: "openFailed", name: file.name }]);
        }
      }
      setReading(null);
    });
  };
  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (files.length) add(files);
  };

  const signedOut = notes !== null && notes !== "failed" && notes.kind === "signedOut";
  const entries = useMemo(() => (notes !== null && notes !== "failed" && notes.kind === "ready" ? notes.entries : []), [notes]);
  const partial = notes !== "failed" && notes?.kind === "ready" && notes.incomplete;
  const deferred = useDeferredValue(query);
  const result = useMemo(() => searchSources(deferred, entries, docs), [deferred, entries, docs]);
  const [library, setLibrary] = useState<{ term: string; hits: LibraryHit[] | null | undefined } | null>(null);
  const busy = library?.hits === undefined && library !== null;
  async function lookup() {
    setLibrary({ term: query, hits: undefined });
    const hits = await searchLibrary(query, BASE_PATH).catch(() => null);
    setLibrary({ term: query, hits });
  }
  const asked = deferred.trim() !== "";
  const canOpen = supported && sources.length > 0;

  return <div className={styles.content}
    // The notebook saves and removes without telling anyone: read the notes again when the reader comes back here.
    onFocus={(event) => { if (notes !== null && !event.currentTarget.contains(event.relatedTarget)) setAttempt((n) => n + 1); }}>
    <p>{t.intro}</p>
    {/* The browser names its own file button in its own language, so ours opens it. */}
    <input ref={picker} type="file" hidden tabIndex={-1} multiple accept="application/pdf,.pdf" aria-label={t.addPdf} onChange={pick} />
    <Button tone="secondary" onClick={() => picker.current?.click()}>{t.addPdf}</Button>
    {reading !== null && <p role="status">{t.reading(reading)}</p>}
    {failures.map((f, i) => <p key={i} role="alert">{t[f.kind](f.name)}</p>)}
    {docs.length > 0 && <ul className={styles.list}>
      {docs.map((doc) => <li key={doc.key} className={styles.item}>
        <strong>{doc.file.name}</strong>
        <small>{t.pages(doc.count)}</small>
        {doc.pages.length < doc.count && <p>{t.partialPdf(doc.pages.length, doc.count)}</p>}
        {doc.pages.every((p) => p.text === "") && <p>{t.noText}</p>}
        <Button tone="quiet" onClick={() => setDocs((list) => list.filter((d) => d.key !== doc.key))}>{t.remove}</Button>
      </li>)}
    </ul>}
    {notes === null && <p role="status">{t.notesLoading}</p>}
    {signedOut && <p role="alert">{t.signedOut}</p>}
    {(notes === "failed" || partial) && <div>
      <p role="alert">{partial && entries.length > 0 ? t.notesPartial : t.notesUnavailable}</p>
      <Button tone="quiet" onClick={() => { setNotes(null); setAttempt((n) => n + 1); }}>{t.retry}</Button>
    </div>}
    <SearchField fill label={t.search} value={query} onChange={setQuery} />
    {supported && !signedOut && <SearchStrategy documentId={documentId} />}
    <p>{t.libraryHint}</p>
    <Button tone="quiet" disabled={busy || query.trim().length < 3 || query.length > 240}
      onClick={() => { void lookup(); }}>{t.library}</Button>
    {library && library.term === query && <section aria-label={t.library}>
      {library.hits === undefined ? <p role="status">{t.waiting}</p>
        : library.hits === null ? <p role="alert">{t.failed}</p>
        : library.hits.length === 0 ? <p role="status">{t.emptyLibrary}</p>
        : <ul>{library.hits.map((hit) => <li key={hit.url}>
          <a href={hit.url} target="_blank" rel="noopener noreferrer">{hit.title}</a>
          <p>{hit.authors} {hit.doi}</p>
        </li>)}</ul>}
    </section>}
    <p role="status">
      {!asked ? null : result.total === 0 ? (notes === null || reading !== null ? null : t.noMatches)
        : result.total > result.hits.length ? t.shown(result.hits.length, result.total) : t.found(result.total)}
    </p>
    {result.hits.length > 0 && <ul className={styles.list}>
      {result.hits.map((hit) => <li key={hit.key} className={styles.item}>
        <strong>{title(hit)}</strong>
        <p>{hit.snippet.cutBefore && "…"}{hit.snippet.before}<mark>{hit.snippet.match}</mark>{hit.snippet.after}{hit.snippet.cutAfter && "…"}</p>
        {hit.kind === "pdf" && canOpen && <Button tone="quiet"
          onClick={() => requestPdfOpen({ file: hit.doc.file, key: pdfKey(hit.doc.file), page: hit.page })}>{t.openPage}</Button>}
      </li>)}
    </ul>}
  </div>;
}

const title = (hit: Hit) => (hit.kind === "note"
  ? t.note(hit.entry.source.label, hit.entry.page)
  : t.pdf(hit.doc.file.name, hit.page));
