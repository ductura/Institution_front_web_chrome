/**
 * ARH-W1: the server refused a request because the session has no confirmed second factor (403 with
 * `reason`, SRV #1727). createApi announces it here and the signed-in shell reads the state again, so the
 * person is led to the confirmation instead of "you have no right". Screens need nothing of their own.
 */
const REASONS: ReadonlySet<string> = new Set(["second_factor_required", "second_factor_enrolment_required"]);
const listeners = new Set<() => void>();

export function asksSecondFactor(reason: string | undefined): boolean {
  return reason !== undefined && REASONS.has(reason);
}

export function announceSecondFactor(): void {
  for (const listener of [...listeners]) listener();
}

/** Hears every refusal for a missing second factor; returns how to stop. */
export function onSecondFactorAsked(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
