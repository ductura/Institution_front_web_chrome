// ARH-W1: what a page may say after a write. "Refused" is a promise that nothing was written, so only answers the
// server gives before it writes count. A lost connection, a 5xx and a 200 with an unreadable body prove nothing.
import { asksSecondFactor } from "@/client/second-factor-signal";

const NOT_WRITTEN: readonly number[] = [400, 401, 403, 404, 409, 413, 415, 422, 429];

/** Any answer of the generated client, or a test's loose one. */
export type AnyAnswer = { ok: true } | { ok: false; status: number; code: string; reason?: string };
export type Refusal = { kind: "refused"; status: number; code: string; reason?: string };
export type WriteOutcome<R extends AnyAnswer = AnyAnswer> = { kind: "done"; result: Extract<R, { ok: true }> } | Refusal | { kind: "unconfirmed" };

/**
 * `notWrittenAt` is an exception for one call: statuses (a 503) that this route's contract promises to send only when
 * nothing was written. No route promises that today, so leave it out unless the contract says so.
 */
export type OutcomeOptions<R extends AnyAnswer = AnyAnswer> = {
  notWrittenAt?: readonly number[];
  /** What this write must answer to count as done (the status, the id it was sent for); anything else is unconfirmed. */
  expected?: (result: Extract<R, { ok: true }>) => boolean;
};

export function writeOutcome<R extends AnyAnswer>(answer: R, options: OutcomeOptions<R> = {}): WriteOutcome<R> {
  if (answer.ok) {
    const result = answer as Extract<R, { ok: true }>;
    return options.expected?.(result) === false ? { kind: "unconfirmed" } : { kind: "done", result };
  }
  const { status, code, reason } = answer;
  const notWritten = status === 0 ? code === "client_rejected" : NOT_WRITTEN.includes(status) || (options.notWrittenAt?.includes(status) ?? false);
  return notWritten ? { kind: "refused", status, code, ...(reason === undefined ? {} : { reason }) } : { kind: "unconfirmed" };
}

/** Sends the write and settles its outcome; a call that throws (the connection broke), or an answer `expected` cannot read, is unconfirmed too. */
export async function settleWrite<R extends AnyAnswer>(send: () => Promise<R>, options?: OutcomeOptions<R>): Promise<WriteOutcome<R>> {
  try {
    return writeOutcome(await send(), options);
  } catch {
    return { kind: "unconfirmed" };
  }
}

export type RefusalTexts = Readonly<Record<"invalid" | "signedOut" | "secondFactor" | "denied" | "missing" | "changed" | "tooLarge" | "tooMany", string>>;

/** The shared sentence for a refusal; a page passes its own where it knows more. */
export function refusalText({ status, reason }: Refusal, texts: RefusalTexts): string {
  if (status === 401) return texts.signedOut;
  if (status === 403) return asksSecondFactor(reason) ? texts.secondFactor : texts.denied;
  if (status === 404) return texts.missing;
  if (status === 409) return texts.changed;
  if (status === 413) return texts.tooLarge;
  return status === 429 ? texts.tooMany : texts.invalid;
}
