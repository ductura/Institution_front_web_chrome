"use client";

// NF-S-EVID-IZVOZ-WEB: "Provjera preuzete evidencije". The student picks the downloaded evidencija-rada.zip and the
// browser checks it itself (export-check.ts), on this device, with no request to the server. The verdict carries the
// tone of the receipt check (ReceiptLogCheck): light blue when the file holds, red when it does not.
import { Fingerprint, StepActions, StepSection, TextField } from "@ductura/ui";
import { useRef, useState } from "react";

import { checkEvidenceExport, type ExportCheck } from "./export-check";
import { MAX_EXPORT_ZIP_BYTES } from "./export-zip";
import { exportCheckText as t } from "./messages.hr";
import styles from "./ReceiptLogCheck.module.css";

export type ExportFileCheckProps = {
  /** The check of the file's bytes; the browser's own by default. */
  readonly check?: (bytes: Uint8Array) => Promise<ExportCheck>;
  /** The section's id, unique on the page. */
  readonly id?: string;
};

type Shown = ExportCheck | { readonly kind: "unreadable" } | { readonly kind: "tooLarge" };

/** The lines that say one result; a problem always ends with what the student can do. */
export function exportCheckLines(result: Shown): readonly string[] {
  switch (result.kind) {
    case "verified": return [result.segments === 0 ? t.verifiedEmpty : t.verified(result.segments), t.scope];
    case "problem": return [t[result.part], t.problemNext];
    case "notExport": return [t.notExport];
    case "unsupported": return [t.unsupported];
    case "unreadable": return [t.unreadable];
    case "tooLarge": return [t.tooLarge];
  }
}

const realCheck = (bytes: Uint8Array) => checkEvidenceExport(bytes);

export default function ExportFileCheck({ check = realCheck, id = "evidence-export-check" }: ExportFileCheckProps) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Shown | null>(null);
  // Only the last file picked may answer.
  const turn = useRef(0);
  async function run(file: File | undefined) {
    if (file === undefined) return;
    const mine = ++turn.current;
    setBusy(true);
    setResult(null);
    let answer: Shown;
    // A file larger than any export is refused by its size, before the tab reads it into memory.
    if (file.size > MAX_EXPORT_ZIP_BYTES) {
      answer = { kind: "tooLarge" };
    } else {
      try {
        answer = await check(new Uint8Array(await file.arrayBuffer()));
      } catch {
        answer = { kind: "unreadable" };
      }
    }
    if (mine !== turn.current) return;
    setBusy(false);
    setResult(answer);
  }
  const tone = result?.kind === "verified" ? "ok" : result?.kind === "problem" ? "bad" : null;
  return (
    <StepSection id={id} label={t.title} heading>
      <p className="note">{t.lead}</p>
      <StepActions>
        <TextField label={t.pick} type="file" accept=".zip,application/zip" busy={busy}
          onChange={(event) => { const picked = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void run(picked); }} />
      </StepActions>
      <div role={result?.kind === "problem" ? "alert" : "status"} data-testid="export-check-result" data-kind={result?.kind ?? ""}>
        {busy ? <p className="note">{t.busy}</p> : result !== null && exportCheckLines(result).map((line, i) => (
          i === 0 && tone !== null ? (
            <p key={line} className={styles.verdict} data-tone={tone}>
              <span className={styles.mark} aria-hidden="true">{tone === "ok" ? "✓" : "!"}</span>
              {line}
            </p>
          ) : <p key={line} className="note">{line}</p>
        ))}
        {!busy && result !== null && (result.kind === "verified" || result.kind === "problem") && (
          <>
            <p className="note">{t.fingerprint}</p>
            <Fingerprint value={result.sha256} />
          </>
        )}
      </div>
    </StepSection>
  );
}
