"use client";

// R-25: "Provjera preuzetog zapisa" on /provjera. The browser checks the picked prenosivi-zapis.zip itself
// (record-check.ts); only on the reader's own click are the receipt's number and fingerprint compared with the institution.
import { Button, Fingerprint, StepActions, StepSub, TextField } from "@ductura/ui";
import { useRef, useState } from "react";

import { formatDateTimeHr } from "@/lib/i18n/hr";

import verdictStyles from "../../student/evidence/ReceiptLogCheck.module.css";
import type { Verify } from "./model";
import { checkPortableRecord, compareWithInstitution, MAX_RECORD_ZIP_BYTES, type InstitutionAnswer, type RecordCheck, type RecordFacts } from "./record-check";
import { recordCheckText as t } from "./record-messages.hr";
import styles from "./RecordFileCheck.module.css";

type Shown = RecordCheck | { readonly kind: "unreadable" | "tooLarge" };

function Verdict({ ok, children }: { ok: boolean; children: string }) {
  return (
    <p className={verdictStyles.verdict} data-tone={ok ? "ok" : "bad"}>
      <span className={verdictStyles.mark} aria-hidden="true">{ok ? "✓" : "!"}</span>
      {children}
    </p>
  );
}

function Facts({ facts }: { facts: RecordFacts }) {
  return (
    <dl className={styles.facts}>
      <dt>{t.submissionId}</dt>
      <dd>{facts.submissionId}</dd>
      <dt>{t.requestedAt}</dt>
      <dd><time dateTime={facts.requestedAt}>{formatDateTimeHr(facts.requestedAt)}</time></dd>
      <dt>{t.signedAt}</dt>
      <dd><time dateTime={facts.signedAt}>{formatDateTimeHr(facts.signedAt)}</time></dd>
      <dt>{t.fingerprint}</dt>
      <dd><Fingerprint value={facts.artifactSha256} /></dd>
      <dt>{t.keyLabel}</dt>
      <dd>{facts.keyLabel}</dd>
    </dl>
  );
}

function Institution({ facts, verify }: { facts: RecordFacts; verify: Verify }) {
  const [answer, setAnswer] = useState<InstitutionAnswer | "pending" | null>(null);
  const settled = answer === "confirmed" || answer === "otherKey" || answer === "notMatched";
  return (
    <div className={styles.compare}>
      {!settled && (
        <>
          <p className="note">{t.compareLead}</p>
          <StepActions>
            <Button tone="secondary" busy={answer === "pending"} onClick={() => {
              setAnswer("pending");
              void compareWithInstitution(facts, verify).then(setAnswer);
            }}>{t.compare}</Button>
          </StepActions>
        </>
      )}
      <div role="status">
        {answer === "pending" && <p className="note">{t.comparing}</p>}
        {settled && <Verdict ok={answer === "confirmed"}>{t[answer]}</Verdict>}
        {(answer === "unavailable" || answer === "rateLimited") && <p className="note">{t[answer]}</p>}
      </div>
    </div>
  );
}

export default function RecordFileCheck({ verify, check = checkPortableRecord }: { verify: Verify; check?: (bytes: Uint8Array) => Promise<RecordCheck> }) {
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
    if (file.size > MAX_RECORD_ZIP_BYTES) {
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
  return (
    <section id="provjera-zapisa" className={styles.check}>
      <StepSub>{t.title}</StepSub>
      <p className="note">{t.lead}</p>
      <StepActions>
        <TextField label={t.pick} type="file" accept=".zip,application/zip" busy={busy}
          onChange={(event) => { const picked = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void run(picked); }} />
      </StepActions>
      <div role={result?.kind === "problem" ? "alert" : "status"} data-testid="record-check-result" data-kind={result?.kind ?? ""}>
        {busy && <p className="note">{t.busy}</p>}
        {result?.kind === "verified" && (
          <>
            <Verdict ok>{t.verified}</Verdict>
            <p className="note">{t.scope}</p>
            {result.dailyRoot && <p className="note">{t.dailyRoot}</p>}
          </>
        )}
        {result?.kind === "problem" && <><Verdict ok={false}>{t[result.part]}</Verdict><p className="note">{t.problemNext}</p></>}
        {result !== null && result.kind !== "verified" && result.kind !== "problem" && <p className="note">{t[result.kind]}</p>}
      </div>
      {result?.kind === "verified" && <><Facts facts={result} /><Institution facts={result} verify={verify} /></>}
    </section>
  );
}
