"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@ductura/ui";

import { readTimeMachineVersions } from "../../../../client/time-machine";
import { useLocalDocumentId, useLocalSignedOutIfAny } from "../../LocalDocument";
import { BelowBar } from "../../layout-prefs/below-bar";
import { PrintExportDialog } from "../PrintExportDialog";
import { printExportMessages as t } from "../messages.hr";
import type { ReactNode } from "react";
import { docxFailure, downloadSavedDocx, type DocxVersion } from "./DocxDownload";
import { docxDownloadMessages as word } from "./messages.hr";
import { askedLists, askedPlain, askedUncited, DOWNLOAD_WORD_EVENT, PRINT_PREVIEW_EVENT, type UncitedAsk } from "../print-event";

export async function latestExportVersion(documentId: string, title: string): Promise<Exclude<DocxVersion, "loading">> {
  const result = await readTimeMachineVersions(documentId);
  if (result.kind !== "ready") return "unavailable";
  const latest = result.versions[0];
  if (!latest) return null;
  if (latest.savedMinute !== null && !Number.isFinite(Date.parse(latest.savedMinute))) return "unavailable";
  return { documentId, title, versionId: String(latest.revision), savedAt: latest.savedMinute };
}

function OpenWorkPrintExport({ documentId, title, course, uncited, plain, onClose, renderPdf }: {
  uncited?: string;
  plain?: boolean;
  documentId: string;
  course?: string;
  title: string;
  onClose: () => void;
  renderPdf?: RenderPdf;
}) {
  const owner = useOwnerDocument(documentId);
  const [version, setVersion] = useState<DocxVersion>("loading");

  useEffect(() => {
    let open = true;
    void latestExportVersion(documentId, title).then((result) => { if (open) setVersion(result); });
    return () => { open = false; };
  }, [documentId, title]);

  const pdfExport = renderPdf === undefined ? undefined
    : version && typeof version === "object" ? renderPdf({ documentId, versionId: version.versionId, title, uncited, plain }) : null;
  const docxVersion = version && typeof version === "object" ? { ...version, owner, uncited, plain } : version;
  return <PrintExportDialog open onClose={onClose} docxVersion={docxVersion} pdfExport={pdfExport} workTitle={title} course={course} />;
}

/** The host draws the PDF download for a saved version (WEB-1803). */
export type RenderPdf = (version: { documentId: string; versionId: string; title: string; uncited?: string; plain?: boolean }) => ReactNode;

// The open student editor binds the id. The server independently checks the owner
// and keeps the filename neutral for readers, including anonymous review.
function useOwnerDocument(documentId: string): boolean {
  const local = useLocalDocumentId();
  const ended = useLocalSignedOutIfAny();
  return !!local && local === documentId && !ended;
}

export function WorkPrintExport({ documentId, title, course, renderPdf, open: controlled, onOpenChange, overlayTarget }: {
  documentId: string;
  title: string;
  /** The course of the work, shown beside the title. */
  course?: string;
  renderPdf?: RenderPdf;
  /** The page may own the state, so the rehearsal's "Kako će izgledati ispis" opens this dialog. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  overlayTarget?: HTMLElement | null;
}) {
  const owner = useOwnerDocument(documentId);
  const [own, setOwn] = useState(false);
  const [notice, setNotice] = useState("");
  const download = useRef<AbortController | null>(null);
  const open = controlled ?? own;
  const setOpen = onOpenChange ?? setOwn;
  // ED-POB-106, ED-POB-115: the choices belong to one opening of the preview; every other way in asks for none.
  const [{ uncited, plain }, setChoice] = useState<UncitedAsk>({});
  useEffect(() => {
    const preview = (event: Event) => setChoice({ uncited: askedUncited(event), plain: askedPlain(event) || undefined });
    document.addEventListener(PRINT_PREVIEW_EVENT, preview);
    return () => document.removeEventListener(PRINT_PREVIEW_EVENT, preview);
  }, []);
  useEffect(() => {
    if (!notice || notice === word.loading) return;
    const timer = window.setTimeout(() => setNotice(""), 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const request = (event: Event) => {
      event.preventDefault();
      if (download.current) return;
      const controller = new AbortController();
      download.current = controller;
      setNotice(word.loading);
      void (async () => {
        try {
          const version = await latestExportVersion(documentId, title);
          if (controller.signal.aborted) return;
          if (!version || version === "unavailable") {
            setNotice(version === null ? word.noVersion : word.versionUnavailable);
            return;
          }
          const asked = askedUncited(event);
          const result = await downloadSavedDocx({ ...version, owner, uncited: asked, plain: askedPlain(event) || undefined, lists: askedLists(event) || undefined }, controller.signal);
          if (controller.signal.aborted) return;
          setNotice(result.ok ? word.fingerprint(result.snapshotSha256.slice(0, 12)) : docxFailure(result.reason, asked));
        } catch {
          if (!controller.signal.aborted) setNotice(word.errors.downloadFailed);
        } finally {
          if (download.current === controller) download.current = null;
        }
      })();
    };
    document.addEventListener(DOWNLOAD_WORD_EVENT, request);
    return () => {
      document.removeEventListener(DOWNLOAD_WORD_EVENT, request);
      download.current?.abort();
      download.current = null;
    };
  }, [documentId, title, owner]);
  const overlays = <>
    <BelowBar><span role="status" className={notice ? undefined : "sr-only"} data-word-export-status="">{notice}</span></BelowBar>
    {open && <OpenWorkPrintExport key={documentId} documentId={documentId} title={title} course={course} uncited={uncited} plain={plain} onClose={() => { setChoice({}); setOpen(false); }} renderPdf={renderPdf} />}
  </>;
  return <>
    <Button tone="quiet" data-print-open="" onClick={() => { setChoice({}); setOpen(true); }}>{t.title}</Button>
    {overlayTarget ? createPortal(overlays, overlayTarget) : overlays}
  </>;
}
