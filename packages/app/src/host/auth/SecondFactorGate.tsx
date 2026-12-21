"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button, PageFrame } from "@ductura/ui";

import { onSecondFactorAsked } from "../../../../../src/client/second-factor-signal.ts";
import { Enrolment } from "../account/Enrolment";
import { SignOutDialogButton } from "../SignOut";
import { CodeEntry } from "./CodeEntry";
import { secondFactorMessages as t } from "./messages.hr";
import { gateOf, secondFactorPort, type Gate, type SecondFactorPort } from "./second-factor";

/**
 * IDE-2FA-WEB-LOGIKA: reads the second factor once the session is read (auth.second-factor.get) and
 * again on `recheck`. Null while the read runs; then the gate of gateOf. Inactive (no session) it is
 * "pass" and reads nothing.
 *
 * ARH-W1: it also reads again whenever the server refuses a request for the missing factor (403 with
 * `reason`), so every screen leads to the confirmation. That read is quiet: the page stays as it is until
 * the answer comes, because a page taken away and shown again would send the refused request again, forever.
 */
export function useSecondFactorGate(active: boolean, port?: SecondFactorPort): { gate: Gate | null; recheck: () => void } {
  const own = useMemo(() => port ?? secondFactorPort(), [port]);
  const [{ attempt, quiet }, setAsked] = useState({ attempt: 0, quiet: false });
  // The server refused for the factor and no read has said "confirmed" since.
  const demanded = useRef(false);
  const reading = useRef(false);
  // The answer belongs to the read that asked for it: a newer read, or a session that ended, never shows an older answer.
  const [result, setResult] = useState<{ readonly attempt: number; readonly gate: Gate } | null>(null);
  useEffect(() => {
    if (!active) {
      setResult(null);
      demanded.current = false;
      return;
    }
    let live = true;
    reading.current = true;
    void own.read().then((read) => {
      if (!live) return;
      reading.current = false;
      if (read.kind === "ready" && read.state.confirmed) demanded.current = false;
      setResult({ attempt, gate: gateOf(read, demanded.current) });
    });
    return () => {
      live = false;
      reading.current = false;
    };
  }, [active, own, attempt]);
  useEffect(() => {
    if (!active) return;
    return onSecondFactorAsked(() => {
      demanded.current = true;
      // Several refusals at once, or one of the read itself, are answered by the read already running.
      if (reading.current) return;
      reading.current = true;
      setAsked((asked) => ({ attempt: asked.attempt + 1, quiet: true }));
    });
  }, [active]);
  const recheck = useCallback(() => setAsked((asked) => ({ attempt: asked.attempt + 1, quiet: false })), []);
  const gate = !active ? "pass" : result !== null && (quiet || result.attempt === attempt) ? result.gate : null;
  return { gate, recheck };
}

/**
 * The screen between sign-in and the page when the session still needs its second factor: the code
 * (gate "code"), switching it on first (gate "enrol", when the account requires it), the lock after
 * too many attempts, or that the state cannot be read although the server asks for the factor. "Odjava" stays on every one of them. A confirmed code reads the state again, so
 * the page appears only once the server says the session is confirmed.
 */
export function SecondFactorScreen({ gate, recheck, port }: { gate: Exclude<Gate, "pass">; recheck: () => void; port?: SecondFactorPort }) {
  const own = useMemo(() => port ?? secondFactorPort(), [port]);
  const locked = gate === "locked";
  const lede = { locked: t.gate.locked, enrol: t.gate.enrolLead, code: t.gate.lead, unavailable: t.gate.unavailable }[gate];
  const main = useRef<HTMLElement>(null);
  // The screen can replace a page in use: the focus that went with that page comes here, not to the top of the document.
  useEffect(() => {
    if (document.activeElement === null || document.activeElement === document.body) main.current?.focus();
  }, []);
  return (
    <main id="main" className="page" tabIndex={-1} ref={main}>
      <PageFrame title={locked ? t.gate.lockedTitle : t.gate.title} lede={lede}>
        {gate === "code" && <CodeEntry port={own} onConfirmed={recheck} onSignedOut={recheck} />}
        {gate === "enrol" && <Enrolment port={own} onDone={recheck} />}
        {(locked || gate === "unavailable") && <div className="acts"><Button type="button" onClick={recheck}>{t.gate.checkAgain}</Button></div>}
        <div className="acts"><SignOutDialogButton className="btn secondary" /></div>
      </PageFrame>
    </main>
  );
}
