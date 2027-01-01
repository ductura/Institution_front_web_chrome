import { asksSecondFactor } from "@/client/second-factor-signal";

import { gateOf, type SecondFactorPort, type StateRead } from "./second-factor";

/** Why the action did not run although the server would take it after a fresh code. */
export type StepUpProblem = "stepUpCancelled" | "enrol" | "locked";
/** The account's own state; the code itself goes through the dialog of useStepUp. */
export type StepUpPort = Pick<SecondFactorPort, "read">;

type Answer = { readonly kind: string; readonly reason?: string };

/**
 * The server named the second factor in its refusal. The session may count as confirmed and still need a fresh
 * code for this action (IDN-6), so `confirmed` is not asked here. Null: the state says nothing of use to the
 * person, so the refusal itself stays the answer.
 */
function named(read: StateRead): "code" | "enrol" | "locked" | null {
  if (read.kind === "unavailable") return "code";
  if (read.kind !== "ready") return null;
  if (read.state.locked) return "locked";
  return read.state.totp === "active" ? "code" : "enrol";
}

/** A 403 without a reason may still be about the factor: only an unconfirmed session then leads to the code. */
function guessed(read: StateRead): "code" | "enrol" | "locked" | null {
  const gate = gateOf(read);
  return gate === "pass" ? null : gate;
}

/**
 * Runs `call`; when the answer is the refusal `refused` for a missing second factor, `confirm` (useStepUp) asks for
 * the code and the same call is made once more, so nothing is typed again. A second refusal is the answer. What
 * stands in the way otherwise is named, and the caller keeps what the person entered.
 */
export async function withStepUp<T extends Answer>(
  call: () => Promise<T>, refused: T["kind"], confirm: () => Promise<boolean>, port: StepUpPort,
): Promise<T | { readonly kind: StepUpProblem; readonly reason?: undefined }> {
  const first = await call();
  if (first.kind !== refused) return first;
  const read = await port.read();
  const next = asksSecondFactor(first.reason) ? named(read) : guessed(read);
  if (next === null) return first;
  if (next !== "code") return { kind: next };
  return (await confirm()) ? call() : { kind: "stepUpCancelled" };
}
