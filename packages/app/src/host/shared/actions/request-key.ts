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
 * record that was already on screen is the server repeating an earlier write, so this press is sent once more, with a new key.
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

const alreadyShown = <R extends AnyAnswer>(result: Extract<R, { ok: true }>, shown: KeyOptions<R>["shown"]): boolean => {
  const id = shown?.idOf(result);
  return id !== undefined && (shown?.ids.has(id) ?? false);
};

/**
 * The refreshed list shows a record of the person's own with this content. If the screen did not show it when the key was
 * first used, it is the attempt whose answer was lost: its outcome is known, and the same content is a new write again.
 * A record that was there before says nothing, so an earlier "Yes" does not free the key. The same content sent from
 * another tab at the same time cannot be told apart.
 */
export function releaseShown(operation: string, records: readonly { id: string; content: unknown }[]): void {
  const session = currentSession(browserMarkStore())?.tag ?? null;
  const waiting = slots.filter((slot) => slot.operation === operation && slot.session === session && slot.unconfirmed && slot.open === 0 && slot.seen !== undefined);
  if (waiting.length === 0) return;
  const written = waiting.filter((slot) => records.some(({ id, content }) => !slot.seen?.has(id) && fingerprint(content) === slot.content));
  slots = slots.filter((slot) => !written.includes(slot));
}

/** `useRequestKey` for a write outside a component: the content is the one sent now. */
export async function sendWithKey<R extends AnyAnswer>(operation: string, content: unknown, write: (requestKey: string) => Promise<R>, options?: KeyOptions<R>): Promise<WriteOutcome<R>> {
  const once = async (): Promise<WriteOutcome<R>> => {
    const slot = take(operation, content, options?.shown?.ids);
    return settle(slot, await settleWrite(() => write(slot.key), options));
  };
  const isRepeat = (outcome: WriteOutcome<R>) => outcome.kind === "done" && alreadyShown(outcome.result, options?.shown);
  const first = await once();
  if (!isRepeat(first)) return first;
  // The answer freed the old key, so this is a write of its own. Never a third time: then the answer cannot be trusted.
  const second = await once();
  return isRepeat(second) ? { kind: "unconfirmed" } : second;
}

/**
 * `sendWithKey` for a caller that reads the answer itself: gives back the answer, or throws, just as `write` did. It
 * also throws for a 429 after an attempt whose outcome is unknown, so the caller's `catch` must say "not known". Any
 * other refusal after such an attempt comes back with `unconfirmed: true`: say why, and that the outcome is not known.
 */
export async function answerWithKey<R extends AnyAnswer>(operation: string, content: unknown, write: (requestKey: string) => Promise<R>, options?: KeyOptions<R>): Promise<R & { unconfirmed?: true }> {
  let settled: { answer: R } | { error: unknown } | undefined;
  const outcome = await sendWithKey(operation, content, async (requestKey) => {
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
  if (outcome.kind === "unconfirmed" && answer.ok && alreadyShown(answer as Extract<R, { ok: true }>, options?.shown)) throw new Error("The answer is about a record that was already on screen");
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
