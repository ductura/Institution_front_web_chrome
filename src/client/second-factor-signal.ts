/**
 * ARH-W1: the server refused a request because the session has no confirmed second factor (403 with
 * `reason`, SRV #1727). createApi announces it here and the signed-in shell reads the state again, so the
 * person is led to the confirmation instead of "you have no right". Screens need nothing of their own.
 *
 * The page stays mounted under the confirmation, so its requests wait here meanwhile: the shell holds them
 * from the refusal until the session is confirmed, or drops them when the person leaves.
 */
const REASONS: ReadonlySet<string> = new Set(["second_factor_required", "second_factor_enrolment_required"]);
const listeners = new Set<() => void>();
type Hold = { readonly over: Promise<boolean>; readonly end: (confirmed: boolean) => void };
let hold: Hold | null = null;
let dropped = 0;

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

/** From now on the page's requests wait. Held already: nothing changes. */
export function holdRequests(): void {
  if (hold !== null) return;
  let end: (confirmed: boolean) => void = () => undefined;
  const over = new Promise<boolean>((resolve) => { end = resolve; });
  hold = { over, end };
}

/** Lets the waiting requests go (`confirmed`), or ends them without sending. Nothing held: nothing happens. */
export function endHold(confirmed: boolean): void {
  const ended = hold;
  hold = null;
  if (!confirmed) dropped += 1;
  ended?.end(confirmed);
}

/**
 * A request that waited for the confirmation when the person left. It ends as a lost connection does, by
 * throwing: "client_rejected" would say that the input is wrong, and a row of the work's own journal would
 * then wait for the author instead of going with the next sign-in.
 */
export class DroppedRequestError extends Error {
  constructor() {
    super("dropped_with_second_factor");
    this.name = "DroppedRequestError";
  }
}

/** Changes each time a person leaves, so an answer that arrives late is never sent again for the next one. */
export function holdEra(): number {
  return dropped;
}

/** What a request of this operation waits for, null when it may go. The confirmation and the sign-out (`auth.*`) never wait. */
export function heldUntil(operation: string): Promise<boolean> | null {
  return hold === null || operation.startsWith("auth.") ? null : hold.over;
}
