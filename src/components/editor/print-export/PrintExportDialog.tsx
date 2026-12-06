"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Dialog } from "@ductura/ui";

import { DocxDownload, type DocxVersion } from "./docx-download/DocxDownload";
import { docxDownloadMessages } from "./docx-download/messages.hr";
import styles from "./PrintExportDialog.module.css";
import { printExportMessages as t } from "./messages.hr";

export type WorkPrintPreview = { url: string; release: () => void };
export type LoadWorkPreview = (signal: AbortSignal) => Promise<WorkPrintPreview>;

type Props = {
  open: boolean;
  onClose: () => void;
  loadPreview?: LoadWorkPreview;
  docxVersion: DocxVersion;
  /** The PDF download of the host (WEB-1803); without it the dialog keeps the "soon" note. */
  pdfExport?: ReactNode;
  /** The work's title and course for the mock's cover (prototype dlg.print). */
  workTitle?: string;
  course?: string;
};

type Chapter = { level: number; num: string; title: string };

/** The headings of the text in the editor, numbered 1, 1.1 by their level (the prototype reads its own editor too). */
function readChapters(): Chapter[] {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(".ProseMirror h1, .ProseMirror h2, .ProseMirror h3"));
  if (nodes.length === 0) return [];
  const base = Math.min(...nodes.map((n) => Number(n.tagName.slice(1))));
  const counters = [0, 0, 0];
  return nodes.flatMap((n) => {
    const level = Number(n.tagName.slice(1)) - base;
    const title = (n.textContent ?? "").trim();
    if (level > 2 || title === "") return [];
    counters[level] = (counters[level] ?? 0) + 1;
    counters.fill(0, level + 1);
    return [{ level, num: counters.slice(0, level + 1).join("."), title }];
  });
}

/** The prototype's A4 mock: cover and contents (the real pages are made in the PDF and the Word file). */
function A4Mock({ title, course }: { title?: string; course?: string }) {
  const [chapters] = useState(readChapters);
  return (
    <div className={styles.a4} role="region" tabIndex={0} aria-label={t.mockLabel}>
      <div className={`${styles.a4p} ${styles.cover}`}>
        <div>{t.university}<br />{t.faculty}</div>
        <div className={styles.ct}>{title && title.trim() !== "" ? title : t.untitled}</div>
        <div>{course ?? ""}<br />Zagreb, {new Date().getFullYear()}.</div>
      </div>
      <div className={styles.a4p}>
        <h2>{t.contents}</h2>
        {chapters.map((c, i) => <div key={i} style={{ paddingLeft: `${c.level * 1.5}em` }}>{c.num} {c.title}</div>)}
        <div>{t.bibliography}</div>
      </div>
    </div>
  );
}

type Preview = { state: "loading" | "failed" } | { state: "ready"; url: string };

function PrintExportContent({ onClose, loadPreview, docxVersion, pdfExport, workTitle, course }: Omit<Props, "open">) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState<Preview>({ state: "loading" });

  useEffect(() => {
    if (!loadPreview) return;
    const load = loadPreview;
    const controller = new AbortController();
    let resource: WorkPrintPreview | undefined;
    async function requestPreview() {
      try {
        const result = await load(controller.signal);
        if (controller.signal.aborted) {
          result.release();
          return;
        }
        resource = result;
        setPreview({ state: "ready", url: result.url });
      } catch {
        if (!controller.signal.aborted) setPreview({ state: "failed" });
      }
    }
    setPreview({ state: "loading" });
    void requestPreview();
    return () => {
      controller.abort();
      resource?.release();
    };
  }, [attempt, loadPreview]);

  return (
    <Dialog open wide title={t.title} onClose={onClose} initialFocus={closeButton}
      actions={<Button tone="quiet" ref={closeButton} onClick={onClose}>{t.close}</Button>}
    >
      <div className={loadPreview ? styles.preview : undefined}>
        <p className={styles.intro}>{t.intro}</p>
        <A4Mock title={workTitle} course={course} />
        {pdfExport !== undefined ? pdfExport : !loadPreview && <p>{docxDownloadMessages.pdfSoon}</p>}
        {loadPreview && preview.state === "loading" && <p role="status">{t.previewLoading}</p>}
        {loadPreview && preview.state === "failed" && <>
          <p role="alert">{t.previewFailed}</p>
          <Button tone="quiet" onClick={() => setAttempt((previous) => previous + 1)}>{t.retry}</Button>
        </>}
        {loadPreview && preview.state === "ready" && <>
          <a href={preview.url} target="_blank" rel="noopener noreferrer">{t.openPdf}</a>
          <iframe className={styles.pdf} src={preview.url} title={t.pdfTitle} tabIndex={-1} />
        </>}
        <DocxDownload version={docxVersion} />
        <p>{t.docxPartsWaiting}</p>
      </div>
    </Dialog>
  );
}

export function PrintExportDialog({ open, ...props }: Props) {
  // A closed preview has no pending requests or retained PDF.
  return open ? <PrintExportContent {...props} /> : null;
}
