"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button, PageFrame } from "@ductura/ui";

import { endHold, holdRequests, onSecondFactorAsked } from "../../../../../src/client/second-factor-signal.ts";
import { Enrolment } from "../account/Enrolment";
import { SignOutDialogButton } from "../SignOut";
import { CodeEntry } from "./CodeEntry";
import { gateOf, secondFactorPort, type DemandedGate, type SecondFactorPort, type StateRead } from "./second-factor";
import { useSecondFactorWords, type SecondFactorWords } from "./words";

/** A state that has not been read by then counts as unavailable, so the next refusal asks again. */
export const READ_LIMIT_MS = 10_000;

export type SecondFactorGate = {
  /** Null until the first answer for this person; later reads keep the last answer until the new one comes. */
  readonly gate: DemandedGate | null;
  /** The page of this person has been on the screen: it now stays mounted under the confirmation. */
  readonly shown: boolean;
  /** A newer read is on its way. */
  readonly checking: boolean;
  readonly recheck: () => void;
};

/**
 * IDE-2FA-WEB-LOGIKA: reads the second factor of the signed-in `person` (auth.second-factor.get) and
 * again on `recheck`. Without a person it is "pass" and reads nothing; another person starts from nothing.
 *
 * ARH-W1: it also reads again whenever the server refuses a request for the missing factor (403 with
 * `reason`), so every screen leads to the confirmation. From that refusal until the gate passes the page's
 * requests are held (second-factor-signal.ts), so a page that asks on a timer cannot ask in circles.
 * `onSignedOut`: the session turned out to have ended, so the page under the confirmation has to go.
 */
export function useSecondFactorGate(person: string | null, port?: SecondFactorPort, onSignedOut?: () => void): SecondFactorGate {
  const own = useMemo(() => port ?? secondFactorPort(), [port]);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ readonly person: string; readonly attempt: number; readonly gate: DemandedGate; readonly shown: boolean } | null>(null);
  // The server refused for the factor and no read has let the person through since.
  const demanded = useRef(false);
  const reading = useRef(false);
  const last = useRef<{ readonly gate: DemandedGate; readonly shown: boolean } | null>(null);
  const ended = useRef(onSignedOut);
  useEffect(() => { ended.current = onSignedOut; }, [onSignedOut]);

  useEffect(() => {
    if (person === null) return;
    const stop = onSecondFactorAsked(() => {
      demanded.current = true;
      // Before the first page only the shell asks, and it waits for its own answers before it shows anything.
      if (last.current?.shown) holdRequests();
      // Already asking for the code: another read would only take away what the person is typing.
      if (reading.current || (last.current !== null && last.current.gate !== "pass")) return;
      reading.current = true;
      setAttempt((count) => count + 1);
    });
    return () => {
      stop();
      endHold(false);
      demanded.current = false;
      last.current = null;
      setResult(null);
    };
  }, [person]);

  useEffect(() => {
    if (person === null) return;
    let live = true;
    reading.current = true;
    const settle = (read: StateRead) => {
      if (!live) return;
      reading.current = false;
      // The page is not shown again for a session that has ended: the shell reads it and leads to the sign-in.
      const over = read.kind === "signedOut" && last.current?.shown === true && ended.current !== undefined;
      const gate = over ? "unavailable" : gateOf(read, demanded.current);
      const shown = gate === "pass" || last.current?.shown === true;
      last.current = { gate, shown };
      setResult({ person, attempt, gate, shown });
      if (over) ended.current?.();
      if (gate !== "pass") return;
      demanded.current = false;
      endHold(true);
    };
    const limit = setTimeout(() => settle({ kind: "unavailable" }), READ_LIMIT_MS);
    // An answer after the limit still counts, unless a newer read has started.
    void own.read().then((read) => {
      clearTimeout(limit);
      settle(read);
    });
    return () => {
      live = false;
      reading.current = false;
      clearTimeout(limit);
    };
  }, [person, own, attempt]);

  const recheck = useCallback(() => setAttempt((count) => count + 1), []);
  if (person === null) return { gate: "pass", shown: false, checking: false, recheck };
  const mine = result?.person === person ? result : null;
  return { gate: mine?.gate ?? null, shown: mine?.shown ?? false, checking: mine?.attempt !== attempt, recheck };
}

/**
 * The screen between sign-in and the page when the session still needs its second factor: the code
 * (gate "code"), switching it on first (gate "enrol", when the account requires it), the lock after
 * too many attempts, or that the state cannot be read although the server asks for the factor. "Odjava"
 * stays on every one of them. A confirmed code reads the state again, so the page appears only once the
 * server says the session is confirmed. `covers`: it stands over a page (PageCover.tsx), which keeps `#main`.
 */
export function SecondFactorScreen(props: ScreenProps) {
  const t = useSecondFactorWords()?.auth;
  return t === undefined ? null : <Screen {...props} t={t} />;
}

type ScreenProps = {
  gate: Exclude<DemandedGate, "pass">;
  recheck: () => void;
  checking?: boolean;
  port?: SecondFactorPort;
  covers?: boolean;
};

/** Mounted only once the words are here, so the focus it takes finds its element. */
function Screen({ gate, recheck, checking = false, port, covers = false, t }: ScreenProps & { t: SecondFactorWords["auth"] }) {
  const own = useMemo(() => port ?? secondFactorPort(), [port]);
  const locked = gate === "locked";
  const lede = { locked: t.gate.locked, enrol: t.gate.enrolLead, code: t.gate.lead, unavailable: t.gate.unavailable }[gate];
  const main = useRef<HTMLElement>(null);
  // Alone it replaces the loading screen: the focus that went with it comes here, not to the top of the document.
  useEffect(() => {
    if (document.activeElement === null || document.activeElement === document.body) main.current?.focus();
  }, []);
  return (
    <main id={covers ? undefined : "main"} className="page" tabIndex={-1} ref={main}>
      <PageFrame title={locked ? t.gate.lockedTitle : t.gate.title} lede={lede}>
        {gate === "code" && <CodeEntry port={own} onConfirmed={recheck} onSignedOut={recheck} checking={checking} />}
        {gate === "enrol" && <Enrolment port={own} onDone={recheck} />}
        {(locked || gate === "unavailable") && <div className="acts"><Button type="button" busy={checking} busyLabel={t.code.checking} onClick={recheck}>{t.gate.checkAgain}</Button></div>}
        <div className="acts"><SignOutDialogButton className="btn secondary" /></div>
      </PageFrame>
    </main>
  );
}
