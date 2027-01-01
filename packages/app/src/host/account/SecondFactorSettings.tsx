"use client";

import { useEffect, useMemo, useState } from "react";

import { Button, KeyValueList, PageState } from "@ductura/ui";

import { readSession } from "../../../../../src/client/api.ts";

import { secondFactorPort, type SecondFactorPort, type StateRead } from "../auth/second-factor";
import { useStepUp } from "../auth/StepUp";
import { useSecondFactorWords } from "../auth/words";
import { Pane } from "../settings/pane/Pane";
import { Enrolment } from "./Enrolment";
import { RecoveryCodes } from "./RecoveryCodes";

/** At most this many recovery codes left and the page suggests new ones. */
export const FEW_CODES = 2;

/** Whether the profile shows the section: a student-only account without a second factor has nothing to do here. */
export function showsSection(read: StateRead, studentOnly: boolean): boolean {
  if (read.kind === "absent" || read.kind === "signedOut") return false;
  if (read.kind === "unavailable") return !studentOnly;
  return read.state.required || read.state.totp !== "none" || !studentOnly;
}

/**
 * IDE-2FA-WEB-LOGIKA: the second factor on /profil. Off (or begun and not finished): switching it on
 * (Enrolment). On: the state and the recovery codes left, and new recovery codes behind the extra
 * confirmation (useStepUp), shown once. Locked: says so. A server without the routes (404) shows nothing.
 */
export function SecondFactorSettings({ port, studentOnly, onShown }: {
  port?: SecondFactorPort; studentOnly?: boolean;
  /** Whether there is anything to show this person, so the settings' index can name the section. */
  onShown?: (shown: boolean) => void;
}) {
  const own = useMemo(() => port ?? secondFactorPort(), [port]);
  const stepUp = useStepUp(own);
  const words = useSecondFactorWords();
  const [read, setRead] = useState<StateRead | null>(null);
  const [onlyStudent, setOnlyStudent] = useState<boolean | null>(studentOnly ?? null);
  const [attempt, setAttempt] = useState(0);
  const [codes, setCodes] = useState<readonly string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  useEffect(() => {
    let live = true;
    setRead(null);
    void own.read().then((value) => {
      if (live) setRead(value);
    });
    return () => {
      live = false;
    };
  }, [own, attempt]);
  useEffect(() => {
    if (studentOnly !== undefined) return;
    let live = true;
    void readSession().then((session) => {
      if (live) setOnlyStudent(session.kind === "signedIn" && session.session.roles.every((role) => role === "student"));
    });
    return () => {
      live = false;
    };
  }, [studentOnly]);
  const again = () => {
    setCodes(null);
    setError(undefined);
    setAttempt((n) => n + 1);
  };

  const replaceCodes = async () => {
    if (busy || words === null) return;
    setError(undefined);
    if (!(await stepUp.confirm())) return;
    setBusy(true);
    const answer = await own.newRecoveryCodes();
    setBusy(false);
    if (answer.kind === "codes") setCodes(answer.codes);
    else setError(words.auth.failure[answer.reason]);
  };

  const shown = read === null || onlyStudent === null ? undefined : showsSection(read, onlyStudent);
  useEffect(() => {
    if (shown !== undefined) onShown?.(shown);
  }, [shown, onShown]);

  if (shown === false || words === null) return null;
  const t = words.account;
  const body = () => {
    if (read === null || onlyStudent === null) return <PageState kind="loading" label={t.loading} />;
    if (read.kind !== "ready") {
      return <>
        <p role="alert">{t.unavailable}</p>
        <div className="acts"><Button type="button" tone="secondary" onClick={again}>{t.retry}</Button></div>
      </>;
    }
    if (codes !== null) return <RecoveryCodes codes={codes} onDone={again} />;
    const { state } = read;
    if (state.locked) return <p role="status">{t.locked}</p>;
    if (state.totp !== "active") {
      return <>
        <KeyValueList items={[{ id: "state", label: t.state, value: t.off }]} />
        <Enrolment port={own} onDone={again} />
      </>;
    }
    return <>
      <KeyValueList items={[
        { id: "state", label: t.state, value: t.on },
        { id: "codes", label: t.codesLeft, value: String(state.recoveryCodesLeft) },
      ]} />
      {state.recoveryCodesLeft <= FEW_CODES && <p role="status">{t.fewCodes}</p>}
      <p>{t.newCodesNote}</p>
      <div className="acts"><Button type="button" tone="secondary" busy={busy} busyLabel={t.newCodesBusy} onClick={() => void replaceCodes()}>{t.newCodes}</Button></div>
      {error !== undefined && <p role="alert">{error}</p>}
      {stepUp.dialog}
    </>;
  };
  return (
    <div id="dvostruka-potvrda">
      <Pane title={t.heading} hint={t.intro}>
        {body()}
      </Pane>
    </div>
  );
}
