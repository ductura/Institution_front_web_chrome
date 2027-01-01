"use client";

// ED-NOV-16: the types of sources the instructions of the assignment allow (student.assignment-source-rule.get).
// An empty list allows every type. A read that fails or is refused says nothing: the rule is only a warning.
import { useEffect, useState } from "react";

import { createApi } from "../../../../../../src/client/api.ts";
import type { ApiCall } from "../../shared/api-call.ts";
import { useRulesVersion } from "../rules/work-rules/rules-changed";
import { sourceRuleHr as t } from "./source-rule.hr";

export type SourceRule = { readonly allowedTypes: readonly string[]; readonly note: string | null; readonly setAt: string | null };
export type SourceRuleCall = ApiCall<"student.assignment-source-rule.get">;

export async function readSourceRule(call: SourceRuleCall, assignmentId: string): Promise<SourceRule | null> {
  try {
    const answer = await call("student.assignment-source-rule.get", { params: { assignmentId }, query: undefined, body: undefined });
    return answer.ok && answer.status === 200 ? answer.body : null;
  } catch {
    return null;
  }
}

export function useSourceRule(assignmentId: string | undefined): SourceRule | null {
  const [state, setState] = useState<{ for: string; rule: SourceRule | null } | null>(null);
  const version = useRulesVersion();
  useEffect(() => {
    if (assignmentId === undefined) return undefined;
    let live = true;
    void readSourceRule(createApi(), assignmentId).then((rule) => { if (live) setState({ for: assignmentId, rule }); });
    return () => { live = false; };
  }, [assignmentId, version]);
  return state !== null && state.for === assignmentId ? state.rule : null;
}

export const sourceTypeName = (type: string): string =>
  (t.types as Record<string, string>)[type] ?? "druga vrsta";

/** The sources of the work whose type the rule does not allow, in the order of the list. */
export function outsideRule<Item extends { readonly id: string }>(
  items: readonly Item[], sources: unknown, rule: SourceRule | null,
): (Item & { readonly type: string })[] {
  if (rule === null || rule.allowedTypes.length === 0 || !Array.isArray(sources)) return [];
  const types = new Map(sources.map((s: { id?: unknown; type?: unknown } | null) => [s?.id, s?.type]));
  return items.flatMap((item) => {
    const type = types.get(item.id);
    return typeof type === "string" && !rule.allowedTypes.includes(type) ? [{ ...item, type }] : [];
  });
}
