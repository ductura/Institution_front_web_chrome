"use client";

import type { ReactNode } from "react";

import { Button, Card, PageFrame, TextField } from "@ductura/ui";

import { formatDateTimeHr } from "../../lib/i18n/hr";

import LoadAlert from "../shell/LoadAlert";

import type { VerificationCode } from "./code";
import { publicVerificationHr as t } from "./messages.hr";
import type { VerificationResult } from "./verify-receipt";
import styles from "./verification.module.css";

export type VerificationState = VerificationResult | { kind: "idle" | "invalid" | "pending" };
const emptyCode: VerificationCode = { receiptId: "", fingerprint: "" };

// Design alignment 27. 11. 2026. (J-02): the shared long form, "20. studenoga 2026. u 13:05".
function ReceiptTime({ iso }: { iso: string }) {
  return <time dateTime={iso}>{formatDateTimeHr(iso)}</time>;
}

export function VerificationFeedback({ state }: { state: VerificationState }) {
  // Design alignment 27. 11. 2026. (J-02): an unanswered check is the alert box; "Provjeri" asks again.
  if (state.kind === "unavailable") {
    return (
      <>
        <div role="status" />
        <LoadAlert className={styles.unavailable}>{t.unavailable}</LoadAlert>
      </>
    );
  }
  return (
    <div role="status">
      {state.kind !== "idle" && (
        <div className={styles.feedback}>
          <p>{t[state.kind]}</p>
          {(state.kind === "matched" || state.kind === "matchedByCode") && (
            <dl>
              <dt>{t.submittedAt}</dt>
              <dd><ReceiptTime iso={state.submittedAt} /></dd>
              <dt>{t.signedAt}</dt>
              <dd><ReceiptTime iso={state.signedAt} /></dd>
              <dt>{t.keyId}</dt>
              <dd>{state.keyId}</dd>
            </dl>
          )}
        </div>
      )}
    </div>
  );
}

type VerificationFormProps = {
  code?: VerificationCode;
  state: VerificationState;
  onChange?: (code: VerificationCode) => void;
  onVerify?: () => void;
  /** What the page adds under the form, in the same column. */
  children?: ReactNode;
};

export function VerificationForm({ code = emptyCode, state, onChange, onVerify, children }: VerificationFormProps) {
  const pending = state.kind === "pending";
  return (
    <PageFrame title={t.title} lede={t.intro}>
    <Card title={t.formTitle} level={2}>
      <form className={styles.form} onSubmit={(event) => {
        event.preventDefault();
        if (!pending) onVerify?.();
      }}>
        {(["receiptId", "fingerprint"] as const).map((field) => (
          <TextField
            key={field}
            label={t[field]}
            value={code[field]}
            onChange={(event) => onChange?.({ ...code, [field]: event.target.value })}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            busy={pending}
            readOnly={onChange === undefined}
          />
        ))}
        <Button type="submit" busy={pending} disabled={onVerify === undefined}>{t.submit}</Button>
      </form>
      <VerificationFeedback state={state} />
    </Card>
    {children}
    </PageFrame>
  );
}
