"use client";

// WEB-1803, WEB-2005: "Preuzmi PDF" in the print preview, through work.export-pdf.get. The "PDF/A" mark is
// drawn only when the server's answer says so; it is never assumed.
import { useEffect, useRef, useState } from "react";
import { Button } from "@ductura/ui";

import { browserTransport, createApi, goToSignIn } from "../../../../../../src/client/api";
import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";
import { useLocalDocumentId, useLocalSignedOutIfAny } from "@/components/editor/LocalDocument";
import { pdfAttachmentStem } from "@/client/work-file-name";
import { requestPlainPdf, requestUncitedPdf } from "../../../../../../src/client/work-export";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { PdfPagePreview } from "./PdfPagePreview";
import styles from "./PdfExport.module.css";
import { pdfFileName } from "./contract";
import { pdfExportText as t } from "./messages.hr";
import { readPdf, type PdfCall, type PdfResult } from "./pdf";

const defaultCall = (fetchImpl: typeof browserTransport): PdfCall => {
  const api = createApi({ fetchImpl });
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

type Ready = Extract<PdfResult, { kind: "ready" }> & { stem: string };
type Shown = { readonly kind: "idle" } | { readonly kind: "loading" } | Ready | Exclude<PdfResult, { kind: "signed-out" | "ready" }>;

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
  const { role, accounts, page } = useHost();
  const documentId = useLocalDocumentId();
  const signedOut = useLocalSignedOutIfAny();
  if (signedOut) return null;
  const student = page.roles.length === 1 && page.roles[0] === "student" && (role === "student" || accounts?.includes("student"));
  const mode = !student ? "neutral" : !documentId ? "portfolio" : documentId === props.version.documentId ? "owner" : "neutral";
  // A preview belongs to this open dialog and work, never to the next version.
  const key = JSON.stringify([props.assignmentId, mode, props.version.title, props.version.documentId, props.version.versionId, props.version.uncited, props.version.plain]);
  return <PdfActions key={key} mode={mode} {...props} />;
}

function PdfActions({ assignmentId, version, here, mode, call }: Props & { mode: "owner" | "portfolio" | "neutral" }) {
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

  function download(result: Ready, kind: "pdf" | "word") {
    try {
      if (kind === "pdf") {
        downloadBlob(new Blob([result.bytes], { type: "application/pdf" }), result.stem + ".pdf");
        setNotice(t.done);
      } else if (result.docx) {
        const type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        downloadBlob(new Blob([result.docx], { type }), result.stem + ".docx");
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
      // Capture the same response that supplies the verified bytes, including retries.
      // No other reading of the work can supply a historical title.
      let header: string | null = null;
      const send: typeof browserTransport = async (input, init) => {
        if (!mounted.current) throw new Error("stale_export");
        const response = await browserTransport(input, { ...init, cache: "no-store" });
        header = mode === "owner" && response.status === 200 ? response.headers.get("X-Export-Filename") : null;
        return response;
      };
      const result = await readPdf(call ? call() : defaultCall(send), assignmentId, version.documentId,
        plain ? () => requestPlainPdf(assignmentId, version.documentId, uncited, send)
          : uncited === undefined ? undefined : () => requestUncitedPdf(assignmentId, version.documentId, uncited, send));
      if (!mounted.current) return;
      if (result.kind === "signed-out") {
        goToSignIn(appHref(base, here));
        return;
      }
      if (result.kind === "ready") {
        const stem = mode === "portfolio" ? pdfFileName(version.title).slice(0, -4) : pdfAttachmentStem(header);
        const ready = { ...result, stem };
        setShown(ready);
        if (action === "pdf") download(ready, "pdf");
      } else setShown(result);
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
