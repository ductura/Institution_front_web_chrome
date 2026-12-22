"use client";

// ARH-W1: the requestKey of a write that must not happen twice. The same content keeps its key until its outcome is
// known, also through closing and reopening the dialog, so trying again after a lost answer repeats the same write.
import { useCallback, useEffect, useRef } from "react";

import { browserMarkStore, currentSession } from "@/client/session-marks";
import { settleWrite, type AnyAnswer, type OutcomeOptions, type WriteOutcome } from "./write-outcome";

type Slot = { session: string | null; content: string; key: string; open: number; unconfirmed: boolean };

// In memory on purpose: content may be personal, so it never goes to browser storage. A full page load forgets the key.
const slots = new Map<string, Slot>();

/**
 * Same data, same text: key order and undefined fields do not count, as on the wire. A file or a form would read as
 * `{}`, so another file would go with the old key: such content is refused before anything is sent.
 */
const fingerprint = (content: unknown): string => JSON.stringify(content, (_, value: unknown) => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== null && Object.getPrototypeOf(proto) !== null) throw new TypeError("requestKey content must be plain data; describe a file by its name, size and digest");
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)));
}) ?? "";

function take(operation: string, content: unknown): Slot {
  const session = currentSession(browserMarkStore())?.tag ?? null;
  const text = fingerprint(content);
  let slot = slots.get(operation);
  if (!slot || slot.session !== session || slot.content !== text) {
    slot = { session, content: text, key: crypto.randomUUID(), open: 0, unconfirmed: false };
    slots.set(operation, slot);
  }
  slot.open += 1;
  return slot;
}

function settle(operation: string, slot: Slot, outcome: WriteOutcome): void {
  slot.open -= 1;
  if (outcome.kind === "unconfirmed") slot.unconfirmed = true;
  // A 401, 403 or 429 says nothing about an earlier attempt with this key whose answer was lost: that one may be
  // written, so the key stays. A 409 or a 422 always frees it: the server will not take this key with this content again.
  const known = outcome.kind === "done"
    || (outcome.kind === "refused" && (outcome.status === 409 || outcome.status === 422 || (!slot.unconfirmed && slot.open === 0)));
  if (known && slots.get(operation) === slot) slots.delete(operation);
}

/** `useRequestKey` for a write outside a component: the content is the one sent now. */
export async function sendWithKey<R extends AnyAnswer>(operation: string, content: unknown, write: (requestKey: string) => Promise<R>, options?: OutcomeOptions<R>): Promise<WriteOutcome<R>> {
  const slot = take(operation, content);
  const outcome = await settleWrite(() => write(slot.key), options);
  settle(operation, slot, outcome);
  return outcome;
}

/** `sendWithKey` for a caller that reads the answer itself: gives back the answer, or throws, just as `write` did. */
export async function answerWithKey<R extends AnyAnswer>(operation: string, content: unknown, write: (requestKey: string) => Promise<R>, options?: OutcomeOptions<R>): Promise<R> {
  let settled: { answer: R } | { error: unknown } | undefined;
  await sendWithKey(operation, content, async (requestKey) => {
    try {
      const answer = await write(requestKey);
      settled = { answer };
      return answer;
    } catch (error) {
      settled = { error };
      throw error;
    }
  }, options);
  if (settled !== undefined && "answer" in settled) return settled.answer;
  throw settled?.error;
}

/**
 * `const send = useRequestKey("institution.course-assignments.post", content)`, then
 * `await send((requestKey) => api("institution.course-assignments.post", { ..., body: { ...content, requestKey } }))`.
 * `operation` names the write; add the subject's id when one screen offers the same write for several of them.
 * `content` is everything the write says, without the key; for a file, its name, size and digest.
 */
export function useRequestKey(operation: string, content: unknown) {
  const latest = useRef({ operation, content });
  useEffect(() => { latest.current = { operation, content }; });
  return useCallback(<R extends AnyAnswer>(write: (requestKey: string) => Promise<R>, options?: OutcomeOptions<R>): Promise<WriteOutcome<R>> =>
    sendWithKey(latest.current.operation, latest.current.content, write, options), []);
}
