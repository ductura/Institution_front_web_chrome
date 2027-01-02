"use client";

// 5-M21: the assignment's rule for a submission after the deadline, as the student reads it before the deadline and
// beside the submission. Only shown: the server applies the rule, nothing here holds a submission or touches points.
import { useEffect, useState } from "react";

import { createApi } from "@/client/api";

import { deductionLine } from "../../../shared/points-rule/messages.hr";

type Api = ReturnType<typeof createApi>;

/** `signedOut` shows nothing: the page around the rule already leads to the sign-in. */
export type LateRule =
  | { readonly kind: "ready"; readonly allowed: boolean; readonly consequence: string | null; readonly deduction?: string }
  | { readonly kind: "unavailable" }
  | { readonly kind: "signedOut" };
export type LateRuleRead = (assignmentId: string) => Promise<LateRule>;

const failed = (status: number): LateRule => ({ kind: status === 401 ? "signedOut" : "unavailable" });

/** OC-45: the deduction the teacher switched on, in words. A server without the route (404) adds nothing. */
async function readDeduction(assignmentId: string, api: Api): Promise<{ deduction?: string }> {
  const answer = await api("student.assignment-points-rule.get", { params: { assignmentId }, query: undefined, body: undefined });
  if (!answer.ok) {
    if (answer.status === 404) return {};
    throw new Error(answer.code);
  }
  const rule = answer.body?.lateDeduction;
  return rule ? { deduction: deductionLine(rule) } : {};
}

/** student.assignment-late-rule.get; a server without it (404) still answers whether a late submission is allowed. */
export async function readLateRule(assignmentId: string, api: Api = createApi()): Promise<LateRule> {
  try {
    const input = { params: { assignmentId }, query: undefined, body: undefined };
    const rule = await api("student.assignment-late-rule.get", input);
    if (rule.ok) {
      const { lateSubmissionAllowed: allowed, consequence } = rule.body;
      if (typeof allowed !== "boolean") return { kind: "unavailable" };
      return { kind: "ready", allowed, consequence: consequence?.trim() || null, ...(allowed ? await readDeduction(assignmentId, api) : {}) };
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
