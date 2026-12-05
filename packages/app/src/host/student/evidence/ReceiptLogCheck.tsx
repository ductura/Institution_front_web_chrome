"use client";

// EVID-KLIJENT-PROVJERA-WEB: "Provjera u ovom pregledniku" on the student's receipt page. The check
// runs only when the student asks for it; its answer is the browser's own (log-check.ts).
import { Button, StepActions, StepSection } from "@ductura/ui";
import { useState } from "react";

import { goToSignIn } from "../../../../../../src/client/api";
import { browserCheckpointStore, checkReceiptInLog, type LogCheck } from "./log-check";
import { logCheckText as t } from "./messages.hr";
import { apiLogCall } from "./port";

export type ReceiptLogCheckProps = {
  /** The signed receipt as the server gave it. */
  readonly receipt: unknown;
  /** The check; the real one (shared client, local storage, clock) by default. */
  readonly check?: (receipt: unknown) => Promise<LogCheck>;
};

const realCheck = (receipt: unknown) =>
  checkReceiptInLog(receipt, { call: apiLogCall(), store: browserCheckpointStore(), now: () => new Date() });

/** "2026-12-04" as "4. 12. 2026." */
export function dayText(day: string): string {
  const [y, m, d] = day.split("-");
  return `${Number(d)}. ${Number(m)}. ${y}.`;
}

/** The lines that say one result; a problem always ends with what the student can do. */
export function resultLines(result: LogCheck): readonly string[] {
  switch (result.kind) {
    case "verified": return [t.verified.replace("{day}", dayText(result.day)), result.continued ? t.continued : t.first];
    case "pending": return [t.pending];
    case "problem": return [t[result.part], t.problemNext];
    case "unsupported": return [t.unsupported];
    case "signedOut":
    case "unavailable": return [t.unavailable];
  }
}

export default function ReceiptLogCheck({ receipt, check = realCheck }: ReceiptLogCheckProps) {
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
    <StepSection id="sb-log-check" label={t.title} heading>
      <p className="note">{t.lead}</p>
      <div role={result?.kind === "problem" ? "alert" : "status"} data-testid="log-check-result" data-kind={result?.kind ?? ""}>
        {busy ? <p className="note">{t.busy}</p> : result !== null && resultLines(result).map((line) => <p key={line} className="note">{line}</p>)}
      </div>
      <StepActions>
        <Button tone="secondary" busy={busy} busyLabel={t.busyLabel} onClick={() => { if (!busy) void run(); }}>{result === null ? t.run : t.again}</Button>
      </StepActions>
    </StepSection>
  );
}
