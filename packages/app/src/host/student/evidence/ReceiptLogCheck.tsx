"use client";

// EVID-KLIJENT-PROVJERA-WEB: "Provjera u ovom pregledniku" on the student's receipt page. The check
// runs only when the student asks for it; its answer is the browser's own (log-check.ts).
import { Button, StepActions, StepSection } from "@ductura/ui";
import { useState } from "react";

import { goToSignIn } from "../../../../../../src/client/api";
import ExportFileCheck, { type ExportFileCheckProps } from "./ExportFileCheck";
import { browserCheckpointStore, checkReceiptInLog, type LogCheck } from "./log-check";
import { logCheckText as t } from "./messages.hr";
import styles from "./ReceiptLogCheck.module.css";
import { apiLogCall } from "./port";

export type ReceiptLogCheckProps = {
  /** The signed receipt as the server gave it. */
  readonly receipt: unknown;
  /** The check; the real one (shared client, local storage, clock) by default. */
  readonly check?: (receipt: unknown) => Promise<LogCheck>;
  /** NF-S-EVID-IZVOZ-WEB: the check of a downloaded evidence export; the browser's own by default. */
  readonly exportCheck?: ExportFileCheckProps["check"];
};

const realCheck = (receipt: unknown) =>
  checkReceiptInLog(receipt, { call: apiLogCall(), store: browserCheckpointStore(), now: () => new Date() });

/** The lines that say one result; a problem always ends with what the student can do. */
export function resultLines(result: LogCheck): readonly string[] {
  switch (result.kind) {
    // The checkpoint's day is not signed, so it is not stated as a fact.
    case "verified": return [t.verified, result.continued ? t.continued : t.first];
    case "pending": return [t.pending];
    case "problem": return [t[result.part], t.problemNext];
    case "unsupported": return [t.unsupported];
    case "signedOut":
    case "unavailable": return [t.unavailable];
  }
}

/** The verdict's tone (Daniel 9. 12.): light blue when the receipt holds, red when it does not; other answers stay plain. */
function toneOf(result: LogCheck): "ok" | "bad" | null {
  if (result.kind === "verified") return "ok";
  return result.kind === "problem" ? "bad" : null;
}

export default function ReceiptLogCheck({ receipt, check = realCheck, exportCheck }: ReceiptLogCheckProps) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<LogCheck | null>(null);
  const run = async () => {
    setBusy(true);
    const answer = await check(receipt);
    setBusy(false);
    if (answer.kind === "signedOut") return goToSignIn(window.location.pathname);
    setResult(answer);
  };
  return (
    <>
      <StepSection id="sb-log-check" label={t.title} heading>
        <p className="note">{t.lead}</p>
        <div role={result?.kind === "problem" ? "alert" : "status"} data-testid="log-check-result" data-kind={result?.kind ?? ""}>
          {busy ? <p className="note">{t.busy}</p> : result !== null && resultLines(result).map((line, i) => {
            const tone = i === 0 ? toneOf(result) : null;
            return tone === null ? <p key={line} className="note">{line}</p> : (
              <p key={line} className={styles.verdict} data-tone={tone}>
                <span className={styles.mark} aria-hidden="true">{tone === "ok" ? "✓" : "!"}</span>
                {line}
              </p>
            );
          })}
        </div>
        <StepActions>
          <Button tone="secondary" busy={busy} busyLabel={t.busyLabel} onClick={() => { if (!busy) void run(); }}>{result === null ? t.run : t.again}</Button>
        </StepActions>
      </StepSection>
      {/* NF-S-EVID-IZVOZ-WEB: the same page checks a downloaded evidence export too, in the browser. */}
      <ExportFileCheck check={exportCheck} id="sb-export-check" />
    </>
  );
}
