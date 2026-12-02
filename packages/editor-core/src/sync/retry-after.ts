/**
 * WEB-429-SYNC: the one wait the server asks for, read from Retry-After
 * (RFC 9110 §10.2.3). The 429 branch uses it today; the 202 branch of
 * DAN-824 (a pending signature with Retry-After) adds its case to
 * `nextServerWait` and reuses `parseRetryAfter` and `serverWaitMs` as they are.
 *
 * - Never earlier than the server asked: the jitter only adds (up to +20%),
 *   so tabs and devices told the same time do not come back in lockstep.
 * - Without a readable Retry-After the drain's own backoff applies.
 * - The wait is stored in the journal (`SyncMeta.serverWait`), so a reload or
 *   another tab of the same document sends nothing before it either.
 * - After `MAX_RATE_LIMITED_ATTEMPTS` answers in a row the send fails (ERROR,
 *   a manual retry); the queued rows stay in the journal, always.
 */

import { BACKOFF_JITTER, BASE_BACKOFF_MS, backoffBaseMs, type DrainOutcome } from "./drain";
import type { ServerWait } from "./journal-types";

/** Answers asking to wait, in a row, after which the author is told the work is not synced. */
export const MAX_RATE_LIMITED_ATTEMPTS = 5;

/**
 * The longest wait taken from a header. A proxy that sends a day, or a clock
 * set back, must not keep a document off the server for good.
 */
export const MAX_SERVER_WAIT_MS = 10 * 60_000;

/** IMF-fixdate, the form a server sends (RFC 9110 §5.6.7). */
const HTTP_DATE = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/;

/**
 * Retry-After in milliseconds from `nowMs`, capped at `MAX_SERVER_WAIT_MS`;
 * null for a missing or unreadable value. A date in the past is 0.
 */
export function parseRetryAfter(value: string | null | undefined, nowMs: number): number | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (/^\d{1,10}$/.test(text)) return Math.min(Number(text) * 1000, MAX_SERVER_WAIT_MS);
  if (!HTTP_DATE.test(text) || !Number.isFinite(nowMs)) return null;
  const at = Date.parse(text);
  if (!Number.isFinite(at)) return null;
  return Math.min(Math.max(at - nowMs, 0), MAX_SERVER_WAIT_MS);
}

/**
 * The wait before the next send: what the server asked (else the backoff for
 * `attempt`), at least one second, plus 0 to 20% jitter. `jitterFn` returns a
 * number in [0, 1), like Math.random; anything else counts as 0.5.
 */
export function serverWaitMs(retryAfterMs: number | null, attempt: number, jitterFn: () => number = Math.random): number {
  const base = Math.max(retryAfterMs ?? backoffBaseMs(attempt), BASE_BACKOFF_MS);
  let raw: number;
  try {
    raw = jitterFn();
  } catch {
    raw = 0.5;
  }
  const unit = typeof raw === "number" && Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 1) : 0.5;
  return Math.round(base * (1 + BACKOFF_JITTER * unit));
}

/** A stored wait this module could have written, or null. */
function readWait(value: unknown): ServerWait | null {
  if (typeof value !== "object" || value === null) return null;
  const { notBefore, attempts } = value as Partial<ServerWait>;
  return typeof notBefore === "number" && Number.isFinite(notBefore) &&
    typeof attempts === "number" && Number.isSafeInteger(attempts) && attempts >= 1
    ? { notBefore, attempts }
    : null;
}

/**
 * The wait to store with the answer `outcome`, given the stored `previous`.
 * Only a 429 sets one, counting on from the previous; any other answer ends
 * it (null), so the attempts are always the ones in a row.
 */
export function nextServerWait(
  previous: unknown, outcome: DrainOutcome, nowMs: number, jitterFn: () => number = Math.random,
): ServerWait | null {
  if (outcome?.status !== "rate_limited") return null;
  const attempts = (readWait(previous)?.attempts ?? 0) + 1;
  const asked = parseRetryAfter(outcome.retryAfter, nowMs);
  return { attempts, notBefore: nowMs + serverWaitMs(asked, attempts, jitterFn) };
}

/** True once the server asked to wait `MAX_RATE_LIMITED_ATTEMPTS` times in a row. */
export function rateLimitExhausted(wait: ServerWait | null): boolean {
  return wait !== null && wait.attempts >= MAX_RATE_LIMITED_ATTEMPTS;
}

/**
 * Until when nothing may be sent at `nowMs`, or null. A stored value that is
 * unreadable or further away than any wait this module writes (the clock was
 * set back) holds nothing: it must never keep the document off the server.
 */
export function waitInForce(stored: unknown, nowMs: number): number | null {
  const wait = readWait(stored);
  if (wait === null || !(nowMs < wait.notBefore)) return null;
  return wait.notBefore - nowMs <= MAX_SERVER_WAIT_MS * (1 + BACKOFF_JITTER) ? wait.notBefore : null;
}
