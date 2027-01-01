"use client";

// NF-S-EVID-IZVOZ-WEB: "Preuzmi svoju evidenciju" for one work, before submission or after it (PRODUCT §6 Student 11),
// on the provenance page and in the editor's "Izvezi" menu. The download keeps the bytes only when their SHA-256 is the
// one the server named, as the PDF does (PdfExport); the file check below it is the browser's own (ExportFileCheck).
// The text says the export is no submission and nije dokaz autorstva (PRODUCT §5 rules 1 and 9).
import { Button, Fingerprint, StepActions, StepSection } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { browserTransport, goToSignIn } from "../../../../../../src/client/api";
import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";
import { RecordLimits } from "../../shared/record-limits/RecordLimits";
import { secondFactorPort } from "../../auth/second-factor";
import { useStepUp } from "../../auth/StepUp";
import { withStepUp, type StepUpPort, type StepUpProblem } from "../../auth/with-step-up";
import { EXPORT_FILE_NAME, readEvidenceExport, type ExportDownload, type Transport } from "./export-download";
import ExportFileCheck, { type ExportFileCheckProps } from "./ExportFileCheck";
import { evidenceExportText as t } from "./messages.hr";

type Shown = { readonly kind: "idle" } | { readonly kind: "loading" } | Exclude<ExportDownload, { kind: "signed-out" | "ready" }>
  | { readonly kind: "ready"; readonly sha256: string } | { readonly kind: StepUpProblem };

const FAILURE: Partial<Record<Shown["kind"], string>> = {
  "not-found": t.notFound,
  forbidden: t.forbidden,
  stepUpCancelled: t.stepUpCancelled,
  enrol: t.enrol,
  locked: t.locked,
  mismatch: t.mismatch,
  unavailable: t.unavailable,
};

export type EvidenceExportProps = {
  readonly documentId: string;
  /** Where sign-in returns to; the current path by default. */
  readonly here?: string;
  readonly transport?: Transport;
  readonly save?: (blob: Blob, name: string) => void;
  /** Read when the server asks for a fresh code before the export (IDN-6). */
  readonly secondFactor?: StepUpPort;
  readonly fileCheck?: ExportFileCheckProps["check"];
  /** Secondary where the export stands beside the page's own content. */
  readonly tone?: "primary" | "secondary";
};

export default function EvidenceExport({ documentId, here, transport = browserTransport, save = downloadBlob, secondFactor, fileCheck, tone }: EvidenceExportProps) {
  const [shown, setShown] = useState<Shown>({ kind: "idle" });
  const stepUp = useStepUp();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  // Another work is another export: nothing said about the last one stays, and its request still in flight is
  // aborted and its answer neither saved nor shown under the new work.
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    setShown({ kind: "idle" });
    return () => { request.current?.abort(); request.current = null; };
  }, [documentId]);

  async function start() {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setShown({ kind: "loading" });
    const result = await withStepUp(() => readEvidenceExport(transport, documentId, controller.signal), "forbidden", stepUp.confirm, secondFactor ?? secondFactorPort());
    if (!mounted.current || controller.signal.aborted || request.current !== controller) return;
    request.current = null;
    if (result.kind === "signed-out") {
      goToSignIn(here ?? window.location.pathname);
      return;
    }
    if (result.kind === "ready") {
      save(new Blob([result.bytes], { type: "application/zip" }), EXPORT_FILE_NAME);
      setShown({ kind: "ready", sha256: result.sha256 });
      return;
    }
    setShown(result);
  }

  const failure = FAILURE[shown.kind];
  return (
    <div data-evidence-export>
      <StepSection id="evidence-export" label={t.title} heading>
        <p className="note">{t.lead}</p>
        <p className="note">{t.eventNotes}</p>
        <p className="note">{t.notSubmission}</p>
        <p className="note">{t.notProof}</p>
        <StepActions>
          <Button tone={tone} busy={shown.kind === "loading"} busyLabel={t.loading} onClick={() => { if (shown.kind !== "loading") void start(); }}>
            {failure === undefined ? t.start : t.retry}
          </Button>
        </StepActions>
        <div role={failure === undefined ? "status" : "alert"} data-testid="evidence-export-result" data-kind={shown.kind}>
          {shown.kind === "loading" && <p className="note">{t.loading}</p>}
          {failure !== undefined && <p>{failure}</p>}
          {shown.kind === "ready" && (
            <>
              <p>{t.done}</p>
              <p className="note">{t.fingerprint}</p>
              <Fingerprint value={shown.sha256} />
            </>
          )}
        </div>
      </StepSection>
      {stepUp.dialog}
      <ExportFileCheck check={fileCheck} />
      <RecordLimits />
    </div>
  );
}
