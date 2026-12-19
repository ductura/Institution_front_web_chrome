"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Button, PageFrame } from "@ductura/ui";

import { Enrolment } from "../account/Enrolment";
import { SignOutDialogButton } from "../SignOut";
import { CodeEntry } from "./CodeEntry";
import { secondFactorMessages as t } from "./messages.hr";
import { gateOf, secondFactorPort, type Gate, type SecondFactorPort } from "./second-factor";

/**
 * IDE-2FA-WEB-LOGIKA: reads the second factor once the session is read (auth.second-factor.get) and
 * again on `recheck`. Null while the read runs; then the gate of gateOf. Inactive (no session) it is
 * "pass" and reads nothing.
 */
export function useSecondFactorGate(active: boolean, port?: SecondFactorPort): { gate: Gate | null; recheck: () => void } {
  const own = useMemo(() => port ?? secondFactorPort(), [port]);
  const [attempt, setAttempt] = useState(0);
  // The answer belongs to the read that asked for it: a newer read, or a session that ended, never shows an older answer.
  const [result, setResult] = useState<{ readonly attempt: number; readonly gate: Gate } | null>(null);
  useEffect(() => {
    if (!active) {
      setResult(null);
      return;
    }
    let live = true;
    void own.read().then((read) => {
      if (live) setResult({ attempt, gate: gateOf(read) });
    });
    return () => {
      live = false;
    };
  }, [active, own, attempt]);
  const recheck = useCallback(() => setAttempt((n) => n + 1), []);
  const gate = !active ? "pass" : result?.attempt === attempt ? result.gate : null;
  return { gate, recheck };
}

/**
 * The screen between sign-in and the page when the session still needs its second factor: the code
 * (gate "code"), switching it on first (gate "enrol", when the account requires it), or the lock after
 * too many attempts. "Odjava" stays on every one of them. A confirmed code reads the state again, so
 * the page appears only once the server says the session is confirmed.
 */
export function SecondFactorScreen({ gate, recheck, port }: { gate: Exclude<Gate, "pass">; recheck: () => void; port?: SecondFactorPort }) {
  const own = useMemo(() => port ?? secondFactorPort(), [port]);
  const locked = gate === "locked";
  return (
    <main id="main" className="page" tabIndex={-1}>
      <PageFrame title={locked ? t.gate.lockedTitle : t.gate.title} lede={locked ? t.gate.locked : gate === "enrol" ? t.gate.enrolLead : t.gate.lead}>
        {gate === "code" && <CodeEntry port={own} onConfirmed={recheck} onSignedOut={recheck} />}
        {gate === "enrol" && <Enrolment port={own} onDone={recheck} />}
        {locked && <div className="acts"><Button type="button" onClick={recheck}>{t.gate.checkAgain}</Button></div>}
        <div className="acts"><SignOutDialogButton className="btn secondary" /></div>
      </PageFrame>
    </main>
  );
}
