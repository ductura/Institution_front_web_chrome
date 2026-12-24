"use client";

// ARH-W1: the requestKey of a write that must not happen twice. The same content keeps its key until its outcome is
// known, also through closing and reopening the dialog, so trying again after a lost answer repeats the same write.
import { useCallback, useEffect, useRef } from "react";

import { browserMarkStore, currentSession } from "@/client/session-marks";
import { settleWrite, type AnyAnswer, type OutcomeOptions, type WriteOutcome } from "./write-outcome";

type Ids = ReadonlySet<string>;
/** `seen`: the records the screen showed when this key was first used, for a write whose screen lists what was written. */
type Slot = { operation: string; session: string | null; content: string; key: string; open: number; unconfirmed: boolean; seen: Ids | undefined };

/**
 * For a write that may be meant twice (a second "Yes" in a conversation) on a screen that lists what was written.
 * `ids` are the records on screen when the person presses send, `idOf` the record an answer is about. An answer about a
 * record that was on screen before this key was first used is the server repeating an earlier write, so this press is sent
 * once more, with a new key. A record that came on screen since is the lost attempt itself: this press repeats it.
 */
export type KeyOptions<R extends AnyAnswer = AnyAnswer> = OutcomeOptions<R> & {
  shown?: { ids: Ids; idOf: (result: Extract<R, { ok: true }>) => string | undefined };
};

// One slot per operation AND content, oldest use first: sending B in between does not make the lost answer to A known,
// so going back to A must still repeat A's key. In memory on purpose: content may be personal, so it never goes to
// browser storage. A full page load forgets the keys.
let slots: Slot[] = [];
/** What is remembered: at most this many writes, and this many characters of content (a file of 2 MB is about 2.8 million). */
export const MAX_REMEMBERED = 20;
export const MAX_REMEMBERED_CHARS = 32_000_000;

/**
 * Same data, same text: key order and undefined fields do not count, as on the wire. A file or a form would read as
 * `{}`, so another file would go with the old key: such content is refused before anything is sent.
 */
const fingerprint = (content: unknown): string => JSON.stringify(content, (_, value: unknown) => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== null && Object.getPrototypeOf(proto) !== null) throw new TypeError("requestKey content must be plain data; describe a file by its whole content or its digest");
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)));
}) ?? "";

function take(operation: string, content: unknown, seen: Ids | undefined): Slot {
  const session = currentSession(browserMarkStore())?.tag ?? null;
  const text = fingerprint(content);
  const found = slots.find((slot) => slot.operation === operation && slot.session === session && slot.content === text);
  const slot = found ?? { operation, session, content: text, key: crypto.randomUUID(), open: 0, unconfirmed: false, seen };
  slot.open += 1;
  // What another session sent is dropped here: its keys are never used again, and its content is not ours to hold.
  slots = [...slots.filter((other) => other !== slot && other.session === session), slot];
  trim();
  return slot;
}

/** Forgets the longest unused writes over the limit, never one that is still being sent. */
function trim(): void {
  let chars = slots.reduce((sum, slot) => sum + slot.content.length, 0);
  let count = slots.length;
  slots = slots.filter((slot) => {
    if (slot.open > 0 || (count <= MAX_REMEMBERED && chars <= MAX_REMEMBERED_CHARS)) return true;
    count -= 1;
    chars -= slot.content.length;
    return false;
  });
}

/** What the caller may say about the write, which is about the key and not only about this one answer. */
function settle<R extends AnyAnswer>(slot: Slot, outcome: WriteOutcome<R>): WriteOutcome<R> {
  slot.open -= 1;
  const earlier = slot.unconfirmed || slot.open > 0;
  if (outcome.kind === "unconfirmed") slot.unconfirmed = true;
  // A refusal of this request says nothing about an earlier attempt with this key whose answer was lost: that one may be
  // written, so the key stays. A 409 or a 422 always frees it: the server will not take this key with this content again.
  const known = outcome.kind === "done"
    || (outcome.kind === "refused" && (outcome.status === 409 || outcome.status === 422 || !earlier));
  if (known) slots = slots.filter((other) => other !== slot);
  if (!earlier || outcome.kind !== "refused") return outcome;
  // "Not sent" would deny that earlier attempt, also where the key is free again. A 429 leaves the outcome as unknown as
  // it was; every other refusal has a reason the person must know, so it stays a refusal that says what is not known.
  return outcome.status === 429 ? { kind: "unconfirmed" } : { ...outcome, unconfirmed: true };
}

/**
 * The refreshed list shows a record of the person's own with this content. If the screen did not show it when the key was
 * first used, it is the attempt whose answer was lost: its outcome is known, and the same content is a new write again.
 * A record that was there before says nothing, so an earlier "Yes" does not free the key. The same content sent from
 * another tab at the same time cannot be told apart. Gives back the content that is now known to be written: a screen that
 * still offers it for sending must clear it and say that it was sent, because the next press would write it once more.
 */
export function releaseShown<C>(operation: string, records: readonly { id: string; content: C }[]): C[] {
  const session = currentSession(browserMarkStore())?.tag ?? null;
  const waiting = slots.filter((slot) => slot.operation === operation && slot.session === session && slot.unconfirmed && slot.open === 0 && slot.seen !== undefined);
  if (waiting.length === 0) return [];
  const written = new Map<Slot, C>();
  for (const { id, content } of records) {
    const text = fingerprint(content);
    const slot = waiting.find((one) => one.content === text && !one.seen?.has(id));
    if (slot !== undefined) written.set(slot, content);
  }
  slots = slots.filter((slot) => !written.has(slot));
  return [...written.values()];
}

/** `repeated`: the server answered twice about a record that was on screen before the key was first used. */
async function deliver<R extends AnyAnswer>(operation: string, content: unknown, write: (requestKey: string) => Promise<R>, options?: KeyOptions<R>): Promise<{ outcome: WriteOutcome<R>; repeated: boolean }> {
  const once = async () => {
    const slot = take(operation, content, options?.shown?.ids);
    const outcome = settle(slot, await settleWrite(() => write(slot.key), options));
    const id = outcome.kind === "done" ? options?.shown?.idOf(outcome.result) : undefined;
    return { outcome, repeated: id !== undefined && (slot.seen?.has(id) ?? false) };
  };
  const first = await once();
  if (!first.repeated) return first;
  // The answer freed the old key, so this is a write of its own. Never a third time: then the answer cannot be trusted.
  const second = await once();
  return second.repeated ? { outcome: { kind: "unconfirmed" }, repeated: true } : second;
}

/** `useRequestKey` for a write outside a component: the content is the one sent now. */
export async function sendWithKey<R extends AnyAnswer>(operation: string, content: unknown, write: (requestKey: string) => Promise<R>, options?: KeyOptions<R>): Promise<WriteOutcome<R>> {
  return (await deliver(operation, content, write, options)).outcome;
}

/**
 * `sendWithKey` for a caller that reads the answer itself: gives back the answer, or throws, just as `write` did. It
 * also throws for a 429 after an attempt whose outcome is unknown, so the caller's `catch` must say "not known". Any
 * other refusal after such an attempt comes back with `unconfirmed: true`: say why, and that the outcome is not known.
 */
export async function answerWithKey<R extends AnyAnswer>(operation: string, content: unknown, write: (requestKey: string) => Promise<R>, options?: KeyOptions<R>): Promise<R & { unconfirmed?: true }> {
  let settled: { answer: R } | { error: unknown } | undefined;
  const { outcome, repeated } = await deliver(operation, content, async (requestKey) => {
    try {
      const answer = await write(requestKey);
      settled = { answer };
      return answer;
    } catch (error) {
      settled = { error };
      throw error;
    }
  }, options);
  if (settled === undefined || "error" in settled) throw settled?.error;
  const { answer } = settled;
  if (outcome.kind === "unconfirmed" && !answer.ok && answer.status === 429) throw new Error("429 while the outcome of an earlier attempt is unknown");
  if (repeated) throw new Error("The answer is about a record that was already on screen");
  return outcome.kind === "refused" && outcome.unconfirmed ? { ...answer, unconfirmed: true } : answer;
}

/**
 * `const send = useRequestKey("institution.course-assignments.post", content)`, then
 * `await send((requestKey) => api("institution.course-assignments.post", { ..., body: { ...content, requestKey } }))`.
 * `operation` names the write; add the subject's id when one screen offers the same write for several of them.
 * `content` is everything the write says, without the key; for a file, its whole content or a
 * digest of it, never only its name. Content sent in between does not free the key of a write whose outcome is unknown.
 *
 * A write that SETS a state (a level, a status, a published grade) also puts the last state the screen saw into
 * `content`: set to B and back to A is then a new write and not a repeat of the first A. After success the screen
 * shows the state the server gave back, not the one that was asked for.
 */
export function useRequestKey(operation: string, content: unknown) {
  const latest = useRef({ operation, content });
  useEffect(() => { latest.current = { operation, content }; });
  return useCallback(<R extends AnyAnswer>(write: (requestKey: string) => Promise<R>, options?: KeyOptions<R>): Promise<WriteOutcome<R>> =>
    sendWithKey(latest.current.operation, latest.current.content, write, options), []);
}
