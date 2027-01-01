"use client";

// 5-M21: the assignment's rule for a submission after the deadline, as the student reads it before the deadline and
// beside the submission. Only shown: the server applies the rule, nothing here holds a submission or touches points.
import { useEffect, useState } from "react";

import { createApi } from "@/client/api";

type Api = ReturnType<typeof createApi>;

/** `signedOut` shows nothing: the page around the rule already leads to the sign-in. */
export type LateRule =
  | { readonly kind: "ready"; readonly allowed: boolean; readonly consequence: string | null }
  | { readonly kind: "unavailable" }
  | { readonly kind: "signedOut" };
export type LateRuleRead = (assignmentId: string) => Promise<LateRule>;

const failed = (status: number): LateRule => ({ kind: status === 401 ? "signedOut" : "unavailable" });

/** student.assignment-late-rule.get; a server without it (404) still answers whether a late submission is allowed. */
export async function readLateRule(assignmentId: string, api: Api = createApi()): Promise<LateRule> {
  try {
    const input = { params: { assignmentId }, query: undefined, body: undefined };
    const rule = await api("student.assignment-late-rule.get", input);
    if (rule.ok) {
      const { lateSubmissionAllowed: allowed, consequence } = rule.body;
      return typeof allowed === "boolean" ? { kind: "ready", allowed, consequence: consequence?.trim() || null } : { kind: "unavailable" };
    }
    if (rule.status !== 404) return failed(rule.status);
    const older = await api("student.assignment-late-submission.get", input);
    if (!older.ok) return failed(older.status);
    return typeof older.body.lateSubmissionAllowed === "boolean" ? { kind: "ready", allowed: older.body.lateSubmissionAllowed, consequence: null } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

const server: LateRuleRead = (assignmentId) => readLateRule(assignmentId);

/** The rule of one assignment; null while it is read. */
export function useLateRule(assignmentId: string, read: LateRuleRead = server): LateRule | null {
  const [rule, setRule] = useState<LateRule | null>(null);
  useEffect(() => {
    let live = true;
    setRule(null);
    void read(assignmentId).then((found) => { if (live) setRule(found); }, () => { if (live) setRule({ kind: "unavailable" }); });
    return () => { live = false; };
  }, [assignmentId, read]);
  return rule;
}
