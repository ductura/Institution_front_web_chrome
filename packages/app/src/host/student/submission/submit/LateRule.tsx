"use client";

import { pointsRuleHr } from "../../../shared/points-rule/messages.hr";
import styles from "./LateRule.module.css";
import { useLateRule, type LateRule, type LateRuleRead } from "./late-rule";
import { submitText as t } from "./messages.hr";

type Look = {
  /** The step already says that the deadline has passed and what is allowed, so only the consequence is added. */
  readonly past?: boolean;
  readonly className?: string;
};

/** The rule in words; nothing while it is read. */
export function LateRuleLines({ rule, past = false, className }: Look & { readonly rule: LateRule | null }) {
  if (rule === null || rule.kind === "signedOut") return null;
  if (rule.kind === "unavailable") return <p className={className} data-late-rule="unavailable">{t.lateRule.unavailable}</p>;
  const consequence = rule.allowed ? rule.consequence : null;
  const deduction = rule.allowed ? rule.deduction : undefined;
  return (
    <>
      {!past && <p className={className} data-late-rule={rule.allowed ? "allowed" : "denied"}>{rule.allowed ? t.lateRule.allowed : t.lateRule.denied}</p>}
      {consequence !== null && <p className={[className, styles.consequence].filter(Boolean).join(" ")} data-late-rule="consequence">{`${t.lateRule.consequence} ${consequence}`}</p>}
      {deduction !== undefined && <p className={className} data-late-rule="deduction">{`${deduction} ${pointsRuleHr.studentNote}`}</p>}
    </>
  );
}

export default function LateRuleOf({ assignmentId, read, ...look }: Look & { readonly assignmentId: string; readonly read?: LateRuleRead }) {
  return <LateRuleLines rule={useLateRule(assignmentId, read)} {...look} />;
}
