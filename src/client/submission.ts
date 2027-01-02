/**
 * The browser side of the student's submission (WEB-22, S: PO-17; B-6, B-8).
 *
 * submission.submit-fourth.post (the v4 route, ARH-E4: v3 with up to 5000 AI transfers
 * and an optional message to the teacher, which the web does not send yet; v3 is
 * v2 and its declaration check, PIL-K-IZJAVA-VRATA, plus the word range's
 * warnings, IDE-F3-WEB-PREDAJA-BLOK) goes through createApi under `ductus-protocol: 1`
 * and sends exactly the document and the revision the student sees, never a
 * time, a hash or text. Every answer maps onto one closed table:
 *
 * - 200 is `predano` only when the receipt is exactly the signed v2 shape of
 *   the contract (schema-check) and names the document and revision sent; it
 *   carries the server's `warnings` when the word count is outside the
 *   assignment's range, which never refuses a submission (Daniel 18. 12.);
 * - 409 `blocked` is `odbijeno` with its reason, `record_mismatch` aside,
 *   which is `nedovrseno`;
 * - 408, 503, a broken connection and any shape outside the contract are
 *   `nepoznato`: the work may be submitted, so the page never says it is not;
 * - a 503 reads the state of the submission once (R-203): recorded for the
 *   revision sent, it is `stanje`, because the server records the work before
 *   its receipt is signed; any other state stays `nepoznato`;
 * - 409 `already_requested` reads the state of the submission: `stanje` only
 *   when it is `ceka` or `potvrdeno` for the revision the 409 names (and, for a
 *   receipt, the document sent); `none` or any other revision or document is
 *   `nepoznato`, so the page never says the work is not submitted;
 * - 409 `declaration_required` is `izjava` (PIL-K-IZJAVA-VRATA): a warning that
 *   sends the student to step 2, not an error. The extract declares no error
 *   body for v4, so a 409 body is kept only when it is exactly one of the 409
 *   shapes of submission.submit.post, or `{ status: "declaration_required" }`;
 * - 401 is `session-expired`, the shell's flow for an ended session;
 * - the declared refusals the inventory does not map (`stale_revision`,
 *   `not_acknowledged`, `not_open`, 404, 413, 426 and the refusals of the
 *   request itself) are `greska` with their code; the text is WEB-26's (P-10).
 *
 * The browser does not check the Ed25519 signature (P-4), so nothing here
 * says it is verified.
 *
 * TODO(ugovor): student.submission.get, student.assignment-requirements.get
 * and student.submission-notes.{get,post} come with @ductura/contracts 3.1.0
 * (SRV-19, SRV-25). Until then their shapes are local (below), the caller
 * passes the transport (`LocalCall`) and only tests call them, with invented
 * answers. On 3.1.0 they move to createApi and these schemas are dropped for
 * the contract's.
 */

import { answerWithKey } from "../../packages/app/src/host/shared/actions/request-key";
import { browserTransport, createApi, errorBody, RESPONSES, type ApiOptions, type ApiResult } from "./api";
import { matchesSchema, type Schema } from "./schema-check";
import { SUBMISSION_ATTEMPT_HEADER, validAttemptId, withAttempt } from "./submission-attempt";

export { SUBMISSION_ATTEMPT_HEADER };

/** The route the student submits through: it checks the declaration (409 declaration_required) and warns about the word range. */
const SUBMIT_ROUTE = "submission.submit-fourth.post";
type SubmitSuccess = Extract<ApiResult<typeof SUBMIT_ROUTE>, { ok: true }>;
export type SubmissionReceipt = SubmitSuccess["body"]["receipt"];

/** One bound of the assignment's word range the submitted revision does not meet: the bound and the server's count. */
export type WordWarning = NonNullable<SubmitSuccess["body"]["warnings"]>[number];

export type BlockedReason = "segment_unsigned" | "record_discontinuous" | "no_evidence";
export type SubmitError =
  | "stale_revision" | "not_acknowledged" | "not_open" | "not_found" | "too_large" | "upgrade_required"
  | "forbidden" | "bad_request" | "unsupported_media_type" | "invalid" | "client_rejected";

/** The state of a submission as student.submission.get gives it (SRV-19). */
export type SubmissionState =
  | { readonly kind: "none" }
  /** Recorded, the receipt not bound yet (503 signing). Never "predano". */
  | { readonly kind: "ceka"; readonly revision: number; readonly requestedAt: string }
  | { readonly kind: "potvrdeno"; readonly receipt: SubmissionReceipt };

export type Read<T> =
  | T
  | { readonly kind: "session-expired" }
  | { readonly kind: "greska"; readonly code: "not_found" | "invalid" }
  | { readonly kind: "nepoznato" };

export type SubmissionRead = Read<SubmissionState>;

export type SubmitOutcome =
  /** `warnings` only when the server sent them; the work is submitted either way. */
  | { readonly kind: "predano"; readonly receipt: SubmissionReceipt; readonly warnings?: readonly WordWarning[] }
  | { readonly kind: "odbijeno"; readonly reason: BlockedReason }
  | { readonly kind: "nedovrseno" }
  | { readonly kind: "nepoznato" }
  | { readonly kind: "greska"; readonly code: SubmitError; readonly currentRevision?: number }
  | { readonly kind: "session-expired" }
  /** 409 declaration_required: the assignment asks for a declaration not confirmed for this revision. Not submitted. */
  | { readonly kind: "izjava" }
  /** 409 already_requested, or a 503 after the work was recorded: the server holds `revision`, and the read agrees. */
  | { readonly kind: "stanje"; readonly revision: number; readonly state: Exclude<SubmissionState, { kind: "none" }> };

export type SubmitInput = {
  readonly assignmentId: string;
  readonly documentId: string;
  readonly revision: number;
  /** One logical submission, shared by every retry and read of its state. */
  readonly attemptId?: string | undefined;
};

/** TODO(ugovor): the transport of a route that is not in the published contract yet. */
export type LocalCall = (
  id: "student.submission.get" | "student.assignment-requirements.get" | "student.submission-notes.get" | "student.submission-notes.post",
  input: { readonly params: { readonly assignmentId: string }; readonly attemptId?: string; readonly body?: { readonly assignmentId: string; readonly text: string; readonly requestKey?: string } },
) => Promise<{ ok: true; status: number; body: unknown; attemptId?: string | null } | { ok: false; status: number; code: string; unconfirmed?: true }>;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function schemaAt(id: string, status: string): Schema {
  const schema = RESPONSES.get(id)?.[status]?.content?.["application/json"]?.schema;
  if (schema === undefined) throw new Error(`contract: no ${status} schema for ${id}`);
  return schema;
}

const SUBMITTED = schemaAt(SUBMIT_ROUTE, "200");
// The one receipt shape (SignedSubmissionReceiptV2), read from the contract, never written here.
const RECEIPT = ((SUBMITTED as { properties?: Record<string, Schema> }).properties?.receipt ?? false);
// The receipt's time shape, and a real calendar date and time (schema-check's date-time).
const TIME = { type: "string", format: "date-time", pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{6}Z$" } as const;
const REVISION = { type: "integer", minimum: 1, maximum: Number.MAX_SAFE_INTEGER } as const;
const closed = (properties: Record<string, Schema>): Schema =>
  ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });

// TODO(ugovor): local shapes until 3.1.0 (SRV-19).
const STATE: Schema = {
  oneOf: [
    closed({ state: { const: "none" } }),
    closed({ state: { const: "ceka" }, revision: REVISION, requestedAt: TIME }),
    closed({ state: { const: "potvrdeno" }, receipt: RECEIPT }),
  ],
};
const COUNT = { type: "integer", minimum: 0, maximum: Number.MAX_SAFE_INTEGER } as const;
const REQUIREMENTS: Schema = closed({ wordRange: { anyOf: [{ type: "null" }, closed({ min: COUNT, max: COUNT })] } });
export const NOTE_MAX = 600;
const NOTE_TEXT = { type: "string", minLength: 1, maxLength: NOTE_MAX } as const;
// NF-3 PR-6 (G-9): the notes route writes its time with milliseconds (student.submission-notes.get|post),
// not with the receipt's microseconds; with TIME every note was "nepoznato".
const NOTE_TIME = { type: "string", format: "date-time", pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$" } as const;
const NOTE_FIELDS = { id: { type: "string", minLength: 1 }, text: NOTE_TEXT, createdAt: NOTE_TIME } as const;
// R-146: a note the student wrote after the submission about a left-out source names the submitted version.
const NOTE: Schema = {
  type: "object", additionalProperties: false, required: Object.keys(NOTE_FIELDS),
  properties: { ...NOTE_FIELDS, selfReport: closed({ revision: REVISION }) },
};
const NOTES: Schema = closed({ notes: { type: "array", items: NOTE } });
const NOTE_ADDED: Schema = closed({ note: NOTE });

const BLOCKED: ReadonlySet<string> = new Set(["segment_unsigned", "record_discontinuous", "no_evidence"]);
const REFUSALS: Readonly<Record<string, SubmitError>> = {
  stale_revision: "stale_revision", not_acknowledged: "not_acknowledged", not_open: "not_open",
  not_found: "not_found", too_large: "too_large", upgrade_required: "upgrade_required", forbidden: "forbidden",
  bad_request: "bad_request", unsupported_media_type: "unsupported_media_type", invalid: "invalid",
  client_rejected: "client_rejected",
};
const UNKNOWN = { kind: "nepoznato" } as const;
// The 409 bodies v2 to v4 send: the v1 route's declared ones, and the declaration's (its vectors).
const REFUSED: Schema = { oneOf: [schemaAt("submission.submit.post", "409"), closed({ status: { const: "declaration_required" } })] };
/** The server's 409 when the assignment asks for a declaration that is not confirmed (SRV #646). */
export const DECLARATION_REQUIRED = "declaration_required";
const EXPIRED = { kind: "session-expired" } as const;

/** True when the receipt is exactly the contract's shape and names this assignment, document and revision. */
function receiptFor(receipt: unknown, match: { assignmentId: string; documentId?: string; revision?: number }): receipt is SubmissionReceipt {
  if (!matchesSchema(RECEIPT, receipt)) return false;
  const p = (receipt as SubmissionReceipt).payload;
  // The contract checks only the digits' layout; a receipt dated on no real day is no receipt.
  if (![p.requestedAt, p.dueAt, p.signedAt].every((time) => matchesSchema(TIME, time))) return false;
  return p.assignmentId === match.assignmentId.toLowerCase()
    && (match.documentId === undefined || p.documentId === match.documentId)
    && (match.revision === undefined || p.revision === match.revision);
}

/**
 * One answer of submission.submit.post as an outcome, without the state read
 * of already_requested (`submitWork` does it). `kept` is the error body
 * createApi kept (errorBody), only when it is the contract's for its status.
 */
export function submitOutcomeFrom(
  result: { readonly ok: boolean; readonly status: number; readonly code?: string; readonly body?: unknown },
  kept: unknown,
  sent: SubmitInput,
  echoedAttempt?: string | null,
): SubmitOutcome | { readonly kind: "already_requested"; readonly revision: number } {
  if (result.ok) {
    if (sent.attemptId !== undefined && (!validAttemptId(sent.attemptId) || echoedAttempt !== sent.attemptId)) return UNKNOWN;
    if (result.status !== 200 || !matchesSchema(SUBMITTED, result.body)) return UNKNOWN;
    const { receipt, warnings } = result.body as { receipt: unknown; warnings?: readonly WordWarning[] };
    if (!receiptFor(receipt, sent)) return UNKNOWN;
    return warnings === undefined ? { kind: "predano", receipt } : { kind: "predano", receipt, warnings };
  }
  if (result.status === 401) return EXPIRED;
  if (result.status === 409) {
    // PIL-K-IZJAVA-VRATA: a warning that sends the student to step 2, never a technical error.
    if (result.code === DECLARATION_REQUIRED || (isObject(kept) && (kept.code === DECLARATION_REQUIRED || kept.status === DECLARATION_REQUIRED))) return { kind: "izjava" };
    if (!isObject(kept)) return UNKNOWN;
    if (kept.status === "blocked") {
      if (kept.reason === "record_mismatch") return { kind: "nedovrseno" };
      return BLOCKED.has(String(kept.reason)) ? { kind: "odbijeno", reason: kept.reason as BlockedReason } : UNKNOWN;
    }
    if (kept.status === "already_requested" && typeof kept.revision === "number") {
      return { kind: "already_requested", revision: kept.revision };
    }
    if (kept.status === "stale_revision") {
      return typeof kept.currentRevision === "number" ? { kind: "greska", code: "stale_revision", currentRevision: kept.currentRevision } : UNKNOWN;
    }
    // A 409 is read from its kept body only, never from the status code alone.
    return kept.status === "not_acknowledged" || kept.status === "not_open" ? { kind: "greska", code: kept.status } : UNKNOWN;
  }
  const code = result.code === undefined || !Object.hasOwn(REFUSALS, result.code) ? undefined : REFUSALS[result.code];
  // 408 timeout, 503 unavailable, 500, "unexpected" (and a 429 submitWork no longer waits for): the work may have been submitted.
  return code === undefined ? UNKNOWN : { kind: "greska", code };
}

/**
 * WEB-429-PREDAJA: a 429 is the server asking to wait, not an answer about the work. The same request
 * (the same document and revision, so the same bytes and the same idempotency of the server's
 * already_requested) is sent again once Retry-After has passed, at most RETRY_ATTEMPTS requests in all.
 */
export const RETRY_ATTEMPTS = 5;
/** The wait when Retry-After is missing or not a valid value (RFC 9110 §10.2.3). */
export const RETRY_DEFAULT_MS = 5_000;
/** No request again sooner than this, whatever Retry-After says (0, a date in the past). */
export const RETRY_FLOOR_MS = 1_000;
/** A longer wait is not waited here: the outcome stays `nepoznato` and the page reads the state. */
export const RETRY_MAX_MS = 300_000;

/** The wait in milliseconds that a 429's Retry-After asks for: delay-seconds or an HTTP-date (IMF-fixdate). */
export function retryDelayMs(header: string | null, now: number): number {
  const value = header?.trim() ?? "";
  if (/^[0-9]{1,9}$/.test(value)) return Math.max(Number(value) * 1000, RETRY_FLOOR_MS);
  const at = /^[A-Z][a-z]{2}, [0-9]{2} [A-Z][a-z]{2} [0-9]{4} [0-9]{2}:[0-9]{2}:[0-9]{2} GMT$/.test(value) ? Date.parse(value) : Number.NaN;
  // A date the calendar does not have (31 Feb, a wrong weekday) does not survive the round trip.
  if (Number.isNaN(at) || new Date(at).toUTCString() !== value) return RETRY_DEFAULT_MS;
  return Math.max(at - now, RETRY_FLOOR_MS);
}

/** The wait the page shows: the next request goes at `retryAt` (ms since the epoch); `attempt` is its number. */
export type RetryWait = { readonly retryAt: number; readonly attempt: number };

export type SubmitDeps = {
  /** False once the session has ended in this browser: nothing is sent (D-118). */
  readonly current?: () => boolean;
  /** TODO(ugovor): student.submission.get; without it already_requested is `nepoznato`. */
  readonly local?: LocalCall;
  readonly api?: ApiOptions;
  /**
   * Ends a wait after a 429 (sign-out, the page closed): nothing more is sent, nothing local is touched.
   * Waiting is opt-in: without a signal the caller cannot stop it, so a 429 stays `nepoznato` at once.
   */
  readonly signal?: AbortSignal;
  /**
   * Asked once each wait is over, right before the same request goes again: true only when the
   * server still answers for the session the page was read under. Anything else ends as `nepoznato`,
   * so a request never goes out under a cookie that replaced it (review #1334).
   */
  readonly sameSession?: () => Promise<boolean>;
  /** Told of each wait after a 429, and `null` when it is over. */
  readonly onWait?: (wait: RetryWait | null) => void;
  /** The clock and the timer, for tests. */
  readonly now?: () => number;
  readonly sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
};

/** Resolves after `ms`, or at once when `signal` aborts. Never rejects. */
function sleepFor(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) { resolve(); return; }
    const done = () => { clearTimeout(timer); signal?.removeEventListener("abort", done); resolve(); };
    const timer = setTimeout(done, ms);
    signal?.addEventListener("abort", done, { once: true });
  });
}

type Attempt =
  /** `unavailable`: the server answered 503, which it also does for a recorded submission whose receipt is not signed yet. */
  | { readonly kind: "answer"; readonly outcome: ReturnType<typeof submitOutcomeFrom>; readonly unavailable?: boolean }
  | { readonly kind: "busy"; readonly retryAfter: string | null };

/** One request of `sent`. A 429, whatever its body, is `busy` with its Retry-After. Never throws. */
async function attemptOnce(sent: SubmitInput, deps: SubmitDeps): Promise<Attempt> {
  let answered = 0;
  let echoedAttempt: string | null = null;
  let retryAfter: string | null = null;
  try {
    const transport = deps.api?.fetchImpl ?? browserTransport;
    const measured: NonNullable<ApiOptions["fetchImpl"]> = async (url, init) => {
      const response = await transport(url, withAttempt(init, sent.attemptId));
      echoedAttempt = response.headers.get(SUBMISSION_ATTEMPT_HEADER);
      answered = response.status;
      retryAfter = response.headers.get("retry-after");
      return response;
    };
    const api = createApi({ ...deps.api, fetchImpl: measured, protocol: "1" });
    const result = await api(SUBMIT_ROUTE, {
      params: undefined, query: undefined, body: { documentId: sent.documentId, revision: sent.revision },
    });
    if (!result.ok && answered === 429) return { kind: "busy", retryAfter };
    // A 401 whose body is not JSON reaches here as status 0: it is still the end of the session.
    if (!result.ok && result.status === 0 && answered === 401) return { kind: "answer", outcome: EXPIRED };
    const body = errorBody(result);
    const kept = result.status === 409 && matchesSchema(REFUSED, body) ? body : undefined;
    return { kind: "answer", outcome: submitOutcomeFrom(result, kept, sent, echoedAttempt), unavailable: answered === 503 };
  } catch {
    // A 401 whose body broke off after the headers is still the end of the session; anything else may be submitted.
    if (answered === 429) return { kind: "busy", retryAfter };
    return { kind: "answer", outcome: answered === 401 ? EXPIRED : UNKNOWN, unavailable: answered === 503 };
  }
}

/** Waits until `retryAt` by the clock, never less; false when `signal` ended the wait. */
async function waitUntil(retryAt: number, deps: SubmitDeps): Promise<boolean> {
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? sleepFor;
  for (let left = retryAt - now(); left > 0; left = retryAt - now()) {
    if (deps.signal?.aborted) return false;
    await sleep(left, deps.signal);
  }
  return deps.signal?.aborted !== true;
}

/**
 * Sends one submission of what the student sees. Never throws. A 429 is sent
 * again, the same bytes, after its Retry-After when the caller can stop the
 * wait (`signal`; WEB-429-PREDAJA); after
 * RETRY_ATTEMPTS requests, a wait over RETRY_MAX_MS or a stopped wait it is
 * `nepoznato`, never `predano` and never "not submitted".
 */
export async function submitWork(input: SubmitInput, deps: SubmitDeps = {}): Promise<SubmitOutcome> {
  if (deps.current !== undefined && !deps.current()) return EXPIRED;
  let sent: SubmitInput;
  try {
    // One copy, read once: what is sent is what the answer is checked against, whatever the caller changes meanwhile.
    sent = { assignmentId: String(input.assignmentId), documentId: String(input.documentId), revision: Number(input.revision), attemptId: input.attemptId };
    if (sent.attemptId !== undefined && !validAttemptId(sent.attemptId)) return UNKNOWN;
  } catch {
    return UNKNOWN;
  }
  const now = deps.now ?? Date.now;
  let outcome: ReturnType<typeof submitOutcomeFrom> | undefined;
  let unavailable = false;
  for (let attempt = 1; outcome === undefined; attempt += 1) {
    const answer = await attemptOnce(sent, deps);
    if (answer.kind === "answer") { outcome = answer.outcome; unavailable = answer.unavailable === true; break; }
    // No signal, no wait: a request never goes out after the page that sent it is gone (review #1330).
    if (deps.signal === undefined || attempt >= RETRY_ATTEMPTS) return UNKNOWN;
    const answeredAt = now();
    const delay = retryDelayMs(answer.retryAfter, answeredAt);
    if (delay > RETRY_MAX_MS) return UNKNOWN;
    const retryAt = answeredAt + delay;
    deps.onWait?.({ retryAt, attempt: attempt + 1 });
    const waited = await waitUntil(retryAt, deps);
    deps.onWait?.(null);
    // A sign-out during the wait is the end of the session; a closed page sends nothing more.
    if (deps.current !== undefined && !deps.current()) return EXPIRED;
    if (!waited) return UNKNOWN;
    const same = deps.sameSession === undefined ? true : await deps.sameSession().catch(() => false);
    if (deps.current !== undefined && !deps.current()) return EXPIRED;
    if (!same || deps.signal.aborted) return UNKNOWN;
  }
  // R-203: a recorded submission whose receipt is still being prepared answers 503; only the state says it is recorded.
  const held = outcome.kind === "already_requested" ? outcome.revision : outcome.kind === "nepoznato" && unavailable ? sent.revision : null;
  if (held === null) return outcome as SubmitOutcome;
  if (deps.local === undefined || (sent.attemptId !== undefined && held !== sent.revision)) return UNKNOWN;
  // The session may have ended while the submission was on its way: no second request then.
  if (deps.current !== undefined && !deps.current()) return EXPIRED;
  const state = await readSubmissionState(deps.local, sent.assignmentId, sent.attemptId);
  if (state.kind === "session-expired") return EXPIRED;
  const agrees = (state.kind === "ceka" && state.revision === held)
    || (state.kind === "potvrdeno" && receiptFor(state.receipt, { ...sent, revision: held }));
  return agrees ? { kind: "stanje", revision: held, state } : UNKNOWN;
}

async function readLocal<T>(
  local: LocalCall, call: Parameters<LocalCall>, schema: Schema, ok: readonly number[], take: (body: unknown, echoedAttempt?: string | null) => Read<T>,
  invalid = false,
): Promise<Read<T>> {
  try {
    const result = await local(...call);
    if (result.ok) return ok.includes(result.status) && matchesSchema(schema, result.body) ? take(result.body, result.attemptId) : UNKNOWN;
    if (result.status === 401) return EXPIRED;
    // Refused after an attempt whose outcome is unknown: that attempt may have been written.
    if (result.unconfirmed) return UNKNOWN;
    // A missing, another student's and a malformed id are the same 404 (SRV-22).
    if (result.status === 404) return { kind: "greska", code: "not_found" };
    return invalid && result.status === 422 ? { kind: "greska", code: "invalid" } : UNKNOWN;
  } catch {
    return UNKNOWN;
  }
}

/** student.submission.get (TODO(ugovor)): a receipt for another assignment is `nepoznato`. */
export function readSubmissionState(local: LocalCall, assignmentId: string, attemptId?: string): Promise<SubmissionRead> {
  if (attemptId !== undefined && !validAttemptId(attemptId)) return Promise.resolve(UNKNOWN);
  const input = { params: { assignmentId }, ...(attemptId === undefined ? {} : { attemptId }) };
  return readLocal<SubmissionState>(local, ["student.submission.get", input], STATE, [200], (body, echoedAttempt) => {
    const b = body as { state: string; revision?: number; requestedAt?: string; receipt?: unknown };
    if (b.state === "none") return { kind: "none" };
    if (attemptId !== undefined && echoedAttempt !== attemptId) return UNKNOWN;
    if (b.state === "ceka") return { kind: "ceka", revision: b.revision as number, requestedAt: b.requestedAt as string };
    return receiptFor(b.receipt, { assignmentId }) ? { kind: "potvrdeno", receipt: b.receipt } : UNKNOWN;
  });
}

export type WordRange = { readonly min: number; readonly max: number } | null;

/** student.assignment-requirements.get (TODO(ugovor), PO-12): min above max is `nepoznato`. */
export function readRequirements(local: LocalCall, assignmentId: string): Promise<Read<{ kind: "ready"; wordRange: WordRange }>> {
  const call: Parameters<LocalCall> = ["student.assignment-requirements.get", { params: { assignmentId } }];
  return readLocal(local, call, REQUIREMENTS, [200], (body) => {
    const { wordRange } = body as { wordRange: WordRange };
    return wordRange !== null && wordRange.min > wordRange.max ? UNKNOWN : { kind: "ready", wordRange };
  });
}

export type SubmissionNote = {
  readonly id: string; readonly text: string; readonly createdAt: string;
  /** Present only on a source reported after the submission (R-146): the submitted version it is about. */
  readonly selfReport?: { readonly revision: number };
};

/** student.submission-notes.get (TODO(ugovor), C-5, PD-4). */
export function readNotes(local: LocalCall, assignmentId: string): Promise<Read<{ kind: "ready"; notes: SubmissionNote[] }>> {
  const call: Parameters<LocalCall> = ["student.submission-notes.get", { params: { assignmentId } }];
  return readLocal(local, call, NOTES, [200], (body) => ({ kind: "ready", notes: (body as { notes: SubmissionNote[] }).notes }));
}

/**
 * student.submission-notes.post (TODO(ugovor)): append only. Text that is
 * blank or over 600 characters is not sent (`greska` invalid), the same
 * outcome as the server's 422. The same text after a lost answer goes with the
 * same requestKey (ARH-S9b), so the note is not added twice.
 */
export async function addNote(
  local: LocalCall, assignmentId: string, text: string,
): Promise<Read<{ kind: "added"; note: SubmissionNote }>> {
  if (!matchesSchema(NOTE_TEXT, text) || text.trim() === "") return { kind: "greska", code: "invalid" };
  const call: Parameters<LocalCall> = ["student.submission-notes.post", { params: { assignmentId }, body: { assignmentId, text } }];
  const keyed: LocalCall = (id, input) => answerWithKey(`student.submission-notes.post:${assignmentId}`, { text },
    (requestKey) => local(id, { ...input, body: { assignmentId, text, requestKey } }),
    { expected: (answer) => [200, 201].includes(answer.status) && matchesSchema(NOTE_ADDED, answer.body) });
  return readLocal(keyed, call, NOTE_ADDED, [200, 201], (body) => ({ kind: "added", note: (body as { note: SubmissionNote }).note }), true);
}
