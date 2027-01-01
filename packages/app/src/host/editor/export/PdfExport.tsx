"use client";

// WEB-1803, WEB-2005: "Preuzmi PDF" in the print preview, through work.export-pdf.get. The "PDF/A" mark is
// drawn only when the server's answer says so; it is never assumed.
import { useEffect, useRef, useState } from "react";
import { Button } from "@ductura/ui";

import { createApi, goToSignIn } from "../../../../../../src/client/api";
import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";
import { docxFileName } from "../../../../../../src/components/editor/print-export/docx-download/DocxDownload";
import { requestPlainPdf, requestUncitedPdf } from "../../../../../../src/client/work-export";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { PdfPagePreview } from "./PdfPagePreview";
import styles from "./PdfExport.module.css";
import { pdfFileName } from "./contract";
import { pdfExportText as t } from "./messages.hr";
import { readPdf, type PdfCall, type PdfResult } from "./pdf";

const defaultCall = (): PdfCall => {
  const api = createApi();
  return (id, input) => api(id, input);
};

export type PdfExportVersion = {
  readonly documentId: string;
  readonly versionId: string;
  readonly title: string;
  /** ED-POB-106: the uncited sources the PDF also lists ("all" or ids). */
  readonly uncited?: string;
  /** ED-POB-115: the PDF leaves out the colors of the marker. */
  readonly plain?: boolean;
};

type Shown = { readonly kind: "idle" } | { readonly kind: "loading" } | Exclude<PdfResult, { kind: "signed-out" }>;

const FAILURE: Partial<Record<Shown["kind"], string>> = {
  "not-found": t.notFound,
  forbidden: t.forbidden,
  mismatch: t.mismatch,
  unavailable: t.unavailable,
  refused: t.uncitedRefused,
};

type Props = {
  assignmentId: string;
  /** The server exports the submitted or the last saved revision of this work; `versionId` names no other. */
  version: PdfExportVersion;
  /** The path of the screen, for the way back after sign-in. */
  here: string;
  call?: () => PdfCall;
};

export default function PdfExport(props: Props) {
  // A preview belongs to this open dialog and work, never to the next version.
  const key = JSON.stringify([props.assignmentId, props.version.documentId, props.version.versionId, props.version.uncited, props.version.plain]);
  return <PdfActions key={key} {...props} />;
}

function PdfActions({ assignmentId, version, here, call = defaultCall }: Props) {
  const { base } = useHost();
  const [shown, setShown] = useState<Shown>({ kind: "idle" });
  const [preview, setPreview] = useState(false);
  const [notice, setNotice] = useState("");
  const pending = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function download(result: Extract<PdfResult, { kind: "ready" }>, kind: "pdf" | "word") {
    try {
      if (kind === "pdf") {
        downloadBlob(new Blob([result.bytes], { type: "application/pdf" }), pdfFileName(version.title));
        setNotice(t.done);
      } else if (result.docx) {
        const type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        downloadBlob(new Blob([result.docx], { type }), docxFileName(version.title));
        setNotice(t.wordDone);
      }
    } catch {
      setNotice(t.downloadFailed);
    }
  }

  async function request(action: "preview" | "pdf") {
    if (pending.current) return;
    if (shown.kind === "ready") {
      if (action === "preview") setPreview((open) => !open);
      else download(shown, "pdf");
      return;
    }
    pending.current = true;
    setPreview(action === "preview");
    setShown({ kind: "loading" });
    try {
      const { uncited, plain } = version;
      const result = await readPdf(call(), assignmentId, version.documentId,
        plain ? () => requestPlainPdf(assignmentId, version.documentId, uncited)
          : uncited === undefined ? undefined : () => requestUncitedPdf(assignmentId, version.documentId, uncited));
      if (!mounted.current) return;
      if (result.kind === "signed-out") {
        goToSignIn(appHref(base, here));
        return;
      }
      setShown(result);
      if (result.kind === "ready" && action === "pdf") download(result, "pdf");
    } catch {
      if (mounted.current) setShown({ kind: "unavailable" });
    } finally {
      pending.current = false;
    }
  }

  const failure = FAILURE[shown.kind];
  const expanded = preview && shown.kind === "ready";
  return (
    <div className={styles.export}>
      <p>{t.source}</p>
      {version.uncited !== undefined && <p>{t.uncitedIn}</p>}
      {version.plain && <p>{t.plainIn}</p>}
      <div className={styles.controls}>
        <Button onClick={() => void request("preview")} aria-expanded={expanded} disabled={shown.kind === "loading"}>
          {expanded ? t.hide : failure && preview ? t.retry : t.preview}
        </Button>
        <Button tone="quiet" onClick={() => void request("pdf")} disabled={shown.kind === "loading"}>
          {failure && !preview ? t.retry : t.start}
        </Button>
        {shown.kind === "ready" && shown.docx && (
          <Button tone="quiet" onClick={() => download(shown, "word")}>{t.pairedWord}</Button>
        )}
      </div>
      {shown.kind === "loading" && <p role="status">{t.loading}</p>}
      {failure && <p role="alert">{failure}</p>}
      {shown.kind === "ready" && <>
        <div className={styles.status} role="status">
          {notice && <p>{notice}</p>}
          <p>{shown.docx && <strong>{t.pairedNote} </strong>}{t.cached}</p>
          <p>{shown.pdfA ? <><strong>{t.pdfA}</strong> {t.pdfAExplain}</> : t.plain} {t.fingerprint(shown.sha256.slice(0, 12))}</p>
        </div>
        {preview && <PdfPagePreview bytes={shown.bytes} />}
      </>}
    </div>
  );
}
