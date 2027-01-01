"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@ductura/ui";
import type { PdfPages } from "../../../../../../src/components/editor/sources/proofs/pdf-pages";
import { pdfExportText as t } from "./messages.hr";
import styles from "./PdfExport.module.css";

export function PdfPagePreview({ bytes, onPage }: { bytes: Uint8Array<ArrayBuffer>; onPage?: (page: number) => void }) {
  const [book, setBook] = useState<PdfPages | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const paper = useRef<HTMLElement>(null);
  const [shown, setShown] = useState<{ page: number; text: string } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let disposed = false;
    let opened: PdfPages | undefined;
    async function open() {
      const reader = await import("../../../../../../src/components/editor/sources/proofs/pdf-pages");
      if (disposed) return;
      // PDF.js can transfer its input. Preserve the verified response for the download.
      opened = await reader.openPdf(bytes.slice().buffer);
      if (disposed) return opened.close();
      if (!opened.count) throw new Error("empty pdf");
      setBook(opened);
    }
    void open().catch(() => { if (!disposed) setFailed(true); });
    return () => { disposed = true; void opened?.close().catch(() => undefined); };
  }, [bytes, attempt]);

  useEffect(() => {
    if (!book) return;
    let active = true;
    void book.page(page).then(({ picture, runs }) => {
      const target = canvas.current;
      if (!active || !target) return;
      target.width = picture.width;
      target.height = picture.height;
      const ctx = target.getContext("2d");
      if (!ctx) throw new Error("canvas");
      const all = { x: 0, y: 0, width: target.width, height: target.height };
      picture.draw(ctx, all, all);
      if (paper.current) paper.current.scrollLeft = 0;
      setShown({ page, text: runs.map((r) => r.str).join(" ") });
      onPage?.(page);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [book, page, onPage]);

  if (failed) return <>
    <p role="alert">{t.cannotDisplay}</p>
    <Button tone="quiet" onClick={() => {
      setBook(null); setShown(null); setFailed(false); setAttempt((n) => n + 1);
    }}>{t.retryView}</Button>
  </>;
  const busy = !book || shown?.page !== page;
  const position = book ? t.position(`${page} / ${book.count}`) : t.opening;
  return <>
    <div className={styles.navigation}>
      <Button tone="quiet" disabled={busy || page <= 1} aria-label={t.previous} onClick={() => setPage(page - 1)}>←</Button>
      <span role="status">{busy ? t.opening : position}</span>
      <Button tone="quiet" disabled={!book || busy || page >= book.count} aria-label={t.next} onClick={() => setPage(page + 1)}>→</Button>
    </div>
    {book && <div className={styles.tools}>
      {book.count > 1 && <label>{t.jump}
        <select value={page} disabled={busy} onChange={(e) => setPage(Number(e.currentTarget.value))}>
          {Array.from({ length: book.count }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
      </label>}
      <label>{t.zoom}
        <select value={zoom} disabled={busy} onChange={(e) => setZoom(Number(e.currentTarget.value))}>
          {[100, 125, 150, 200].map((n) => <option key={n} value={n}>{n} %</option>)}
        </select>
      </label>
    </div>}
    <figure ref={paper} tabIndex={zoom > 100 ? 0 : undefined} className={styles.paper} aria-label={position} hidden={busy} data-pdf-page={page}>
      <canvas ref={canvas} aria-hidden="true" style={{ width: zoom + "%", maxWidth: zoom === 100 ? "21cm" : "none" }} />
      {shown && <figcaption className={styles.pageText}>{shown.text}</figcaption>}
    </figure>
  </>;
}
