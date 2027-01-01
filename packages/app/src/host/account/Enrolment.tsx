"use client";

import { useState, type FormEvent } from "react";

import { Button, CodeField, KeyValueList } from "@ductura/ui";

import { secretGroups, totpCode, type SecondFactorPort } from "../auth/second-factor";
import { useSecondFactorWords } from "../auth/words";
import pane from "../settings/pane/settings.module.css";
import { isOtpauthUri, qrPath } from "./qr";
import { RecoveryCodes } from "./RecoveryCodes";

type Step =
  | { readonly kind: "intro" }
  | { readonly kind: "scan"; readonly secret: string; readonly uri: string }
  | { readonly kind: "codes"; readonly codes: readonly string[] };

/** The QR code: black modules on white whatever the theme, because an app's camera reads only that. */
export function QrCode({ uri, label }: { uri: string; label: string }) {
  const { size, d } = qrPath(uri);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size * 4} height={size * 4} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#ffffff" />
      <path d={d} fill="#000000" />
    </svg>
  );
}

/**
 * IDE-2FA-WEB-LOGIKA: switching TOTP on in three steps. "Uključi dvostruku potvrdu" asks the server for a
 * secret (auth.totp-enrolment.post); the QR code and the same key in groups of four go into the app; the
 * first code from the app confirms it (auth.totp-enrolment-confirm.post), and only then are the ten recovery
 * codes shown, once. `onDone` follows "nastavi" after the codes. The secret stays in this component's state
 * only while the step is open.
 */
export function Enrolment({ port, onDone }: { port: Pick<SecondFactorPort, "enrol" | "confirmEnrolment">; onDone: () => void }) {
  const words = useSecondFactorWords();
  const [step, setStep] = useState<Step>({ kind: "intro" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [value, setValue] = useState("");

  if (words === null) return null;
  const { auth, account: t } = words;

  const start = async () => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    const started = await port.enrol();
    setBusy(false);
    if (started.kind === "failed") setError(auth.failure[started.reason]);
    else if (!isOtpauthUri(started.otpauthUri)) setError(t.badUri);
    else setStep({ kind: "scan", secret: started.secret, uri: started.otpauthUri });
  };

  const confirm = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const code = totpCode(value);
    if (code === null) {
      setError(auth.code.totpFormat);
      return;
    }
    setBusy(true);
    setError(undefined);
    const answer = await port.confirmEnrolment(code);
    setBusy(false);
    if (answer.kind === "failed") setError(auth.failure[answer.reason]);
    else {
      setValue("");
      setStep({ kind: "codes", codes: answer.codes });
    }
  };

  if (step.kind === "codes") return <RecoveryCodes codes={step.codes} onDone={onDone} />;
  if (step.kind === "intro") {
    return (
      <div>
        <div className="acts"><Button type="button" busy={busy} busyLabel={t.startBusy} onClick={() => void start()}>{t.start}</Button></div>
        {error !== undefined && <p role="alert">{error}</p>}
      </div>
    );
  }
  return (
    <div>
      <ol>
        <li>{t.steps.app}</li>
        <li>
          {t.steps.scan}
          <div className={pane.code}>
            <QrCode uri={step.uri} label={t.qrLabel} />
            <KeyValueList items={[{ id: "secret", label: t.secretLabel, value: <code translate="no">{secretGroups(step.secret)}</code> }]} />
          </div>
        </li>
        <li>{t.steps.code}</li>
      </ol>
      <form onSubmit={(event) => void confirm(event)} noValidate>
        <CodeField label={t.codeLabel} hint={t.codeHint} error={error} busy={busy} value={value}
          onChange={(event) => setValue(event.target.value)} name="totp" inputMode="numeric" autoComplete="one-time-code"
          spellCheck={false} maxLength={9}
          action={<Button type="submit" busy={busy} busyLabel={t.confirmBusy}>{t.confirm}</Button>} />
      </form>
    </div>
  );
}
