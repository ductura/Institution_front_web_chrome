"use client";

import { useState, type FormEvent } from "react";

import { Button, CodeField } from "@ductura/ui";

import { recoveryCode, totpCode, type CodeCheck, type SecondFactorPort } from "./second-factor";
import { useSecondFactorWords } from "./words";

/**
 * IDE-2FA-WEB-LOGIKA: one code of the second factor, from the app (six digits, auth.totp-verify.post)
 * or, without the app, one recovery code (auth.totp-recovery.post). A code in the wrong form is not
 * sent; a refused one is said under the field and the field keeps it for correcting. Only a 204 of
 * the server calls `onConfirmed`.
 */
export function CodeEntry({ port, onConfirmed, onSignedOut, checking = false }: {
  port: Pick<SecondFactorPort, "verify" | "recover">;
  onConfirmed: () => void;
  /** A 401: the session ended while the person was typing. */
  onSignedOut?: () => void;
  /** The code was right and the state is being read again: the entry waits instead of asking for another one. */
  checking?: boolean;
}) {
  const t = useSecondFactorWords()?.auth;
  const [mode, setMode] = useState<"totp" | "recovery">("totp");
  const [value, setValue] = useState("");
  const [sending, setBusy] = useState(false);
  const busy = sending || checking;
  const [error, setError] = useState<string | undefined>(undefined);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || t === undefined) return;
    const code = mode === "totp" ? totpCode(value) : recoveryCode(value);
    if (code === null) {
      setError(mode === "totp" ? t.code.totpFormat : t.code.recoveryFormat);
      return;
    }
    setBusy(true);
    setError(undefined);
    const result: CodeCheck = mode === "totp" ? await port.verify(code) : await port.recover(code);
    setBusy(false);
    if (result.kind === "confirmed") {
      setValue("");
      onConfirmed();
      return;
    }
    setError(t.failure[result.reason]);
    if (result.reason === "signedOut") onSignedOut?.();
  };

  const switchMode = () => {
    setMode(mode === "totp" ? "recovery" : "totp");
    setValue("");
    setError(undefined);
  };

  if (t === undefined) return null;
  const totp = mode === "totp";
  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <CodeField
        key={mode}
        label={totp ? t.code.totpLabel : t.code.recoveryLabel}
        hint={totp ? t.code.totpHint : t.code.recoveryHint}
        error={error}
        busy={busy}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        name={totp ? "totp" : "recovery"}
        inputMode={totp ? "numeric" : "text"}
        autoComplete={totp ? "one-time-code" : "off"}
        autoCapitalize={totp ? undefined : "characters"}
        spellCheck={false}
        maxLength={totp ? 9 : 24}
        action={<Button type="submit" busy={busy} busyLabel={t.code.checking}>{t.code.submit}</Button>}
      />
      <p>
        <Button type="button" tone="ghost" onClick={switchMode} disabled={busy}>
          {totp ? t.code.useRecovery : t.code.useTotp}
        </Button>
      </p>
    </form>
  );
}
