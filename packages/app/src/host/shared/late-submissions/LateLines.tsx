"use client";

import { Button } from "@ductura/ui";

import styles from "./LateLines.module.css";
import { lateBy, type Late } from "./late";
import { lateText as t } from "./messages.hr";

/** Under one submission: how late it was, and the rule with its consequence. Nothing when the server does not list it. */
export function LateLines({ late, submissionId, when }: { readonly late: Late; readonly submissionId: string; readonly when: (iso: string) => string }) {
  const found = late.read?.kind === "ready" ? late.read.submissions.find((s) => s.submissionId === submissionId) : undefined;
  if (found === undefined) return null;
  const { rule } = found;
  return (
    <div className={styles.late} data-late="">
      <p>{t.by.replace("{time}", lateBy(found.lateBySeconds)).replace("{due}", when(found.dueAt))}</p>
      <p>{rule === null ? t.noRule : (rule.lateSubmissionAllowed ? t.allowed : t.denied).replace("{at}", when(rule.setAt))}</p>
      {rule !== null && rule.consequence !== null && <p className={styles.consequence}>{`${t.consequence} ${rule.consequence}`}</p>}
    </div>
  );
}

/** Once for the list: why the lateness is not shown. An older server says nothing. */
export function LateNotice({ late }: { readonly late: Late }) {
  if (late.read?.kind === "withheld") return <p className={styles.late}>{t.withheld}</p>;
  if (late.read?.kind === "signedOut") return <p className={styles.late} role="alert">{t.signedOut}</p>;
  if (late.read?.kind !== "unavailable") return null;
  return (
    <div className={styles.late} role="alert">
      <p>{t.unavailable}</p>
      <Button tone="quiet" onClick={late.retry}>{t.retry}</Button>
    </div>
  );
}
