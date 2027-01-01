// ED-NOV-16: which types of sources the instructions of an assignment allow, set by its teacher. An empty list allows
// every type; the students only see a warning. A write that gives no answer may have been made: "unconfirmed".
import { createApi, type ApiOptions } from "./api";
import type { MigrationOperations } from "./migration-contract-types.generated";

export type AssignmentSourceRule = MigrationOperations["teacher.assignment-source-rule.get"]["success"]["body"];
export type AssignmentSourceRuleInput = MigrationOperations["teacher.assignment-source-rule.put"]["body"];
export type AssignmentSourceRuleRead =
  | { readonly kind: "ready"; readonly value: AssignmentSourceRule }
  | { readonly kind: "signedOut" | "notFound" | "unavailable" };

const faultOf = (status: number) => (status === 401 ? "signedOut" : status === 404 ? "notFound" : "unavailable");

export async function readAssignmentSourceRule(assignmentId: string, options?: ApiOptions): Promise<AssignmentSourceRuleRead> {
  try {
    const answer = await createApi(options)("teacher.assignment-source-rule.get", { params: { assignmentId }, query: undefined, body: undefined });
    return answer.ok ? { kind: "ready", value: answer.body } : { kind: faultOf(answer.status) };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function saveAssignmentSourceRule(assignmentId: string, body: AssignmentSourceRuleInput, options?: ApiOptions): Promise<AssignmentSourceRuleRead | { readonly kind: "unconfirmed" }> {
  try {
    const answer = await createApi(options)("teacher.assignment-source-rule.put", { params: { assignmentId }, query: undefined, body });
    return answer.ok ? { kind: "ready", value: answer.body } : { kind: faultOf(answer.status) };
  } catch {
    return { kind: "unconfirmed" };
  }
}
