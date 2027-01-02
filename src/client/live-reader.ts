/**
 * The reading side of the live view (WEB-34; DAN-86 with D-142;
 * live.document.get, contract 2.9.1). Ported
 * from Ductus src/client/live-reader.ts at 0cdb0f1 onto createApi: the
 * request goes through the contract's client under `ductus-protocol` "1",
 * and the transport it is given only adds `if-none-match` (the contract's
 * RequestSpec names no request headers yet) and keeps the raw answer, since
 * a document is shown only from its exact bytes.
 *
 * The teacher of the assignment, and the student in the same view, read the
 * last state the student published: one canonical document, never a step,
 * a key or a time. A response is shown only when its bytes are the exact JCS
 * text of a valid document whose SHA-256 equals the ETag; anything else is
 * unavailable, never shown in part. The reader keeps the last document it
 * accepted, so a lost connection only marks the reader's own connection.
 *
 * Timing (4.12 t. 7): one request in flight, one second after a change,
 * then slower while the visible document stays the same. Failures back off from
 * two seconds doubling up to thirty. These are client constants, not the
 * thresholds P-01 to P-04, and the page never shows them.
 *
 * Document v3 (INT-26): a v3 sheet publishes its v3 document, so the reader
 * accepts v1, v3 and v4, each by its own validator and still only from
 * the exact JCS bytes whose SHA-256 is the ETag. A v2 document stays
 * unavailable here, as before (the host's text elements read it).
 */

import type { CanonicalDocumentV4, CanonicalDocumentV5 } from "../../packages/editor-core/src/document/document/schema";
import type { LiveDocument } from "./live-publisher";
import { verifyDocumentSnapshotV4, verifyDocumentSnapshotV5, verifyVersionedDocumentSnapshot } from "../../packages/editor-core/src/document/document/snapshot";

import { browserTransport, createApi, type ApiResult, type ProtocolVersion } from "./api";

const LIVE_PROTOCOL = "1" satisfies ProtocolVersion;

/** The transport createApi is handed: the browser's by default, a test's own. */
type Transport = typeof browserTransport;

export type LiveReadDocument = LiveDocument | CanonicalDocumentV4 | CanonicalDocumentV5;

export type LiveSubmission = { readonly revision: number; readonly attempt: number };
type LivePublication = { submitted: boolean; submission?: LiveSubmission; sharedRevision?: number };

export function teacherLivePublication(headers: Headers): LivePublication | undefined {
  const positive = (value: string | null) => value !== null && /^[1-9][0-9]*$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : undefined;
  const revision = positive(headers.get("ductus-live-revision"));
  if (revision === undefined) return undefined;
  const state = headers.get("ductus-live-state");
  const attemptHeader = headers.get("ductus-live-attempt");
  const attempt = positive(attemptHeader);
  if (state === "shared" && attemptHeader === null) return { submitted: false, sharedRevision: revision };
  if (state === "submitted" && attempt !== undefined) return { submitted: true, submission: { revision, attempt } };
  return undefined;
}

function samePublication(first: LivePublication, second: LivePublication): boolean {
  return first.submitted === second.submitted && first.sharedRevision === second.sharedRevision
    && first.submission?.attempt === second.submission?.attempt && first.submission?.revision === second.submission?.revision;
}

export type LiveRead =
  | ({ kind: "state"; hash: string; document: LiveReadDocument } & LivePublication)
  | ({ kind: "unchanged" } & LivePublication)
  | { kind: "empty" }
  | { kind: "signedOut" | "notFound" | "unavailable" };

// A proxy can prefix a compressed representation's ETag with W/. The digest
// still has to match the verified canonical bytes (or the held hash on 304).
export function liveDocumentDigest(tag: string | null): string | null {
  return /^(?:W\/)?"([0-9a-f]{64})"$/.exec(tag ?? "")?.[1] ?? null;
}

/**
 * The header the route sets on the bytes of the submitted revision (DAN-332,
 * #826 PR 2, `LIVE_STATE_HEADER` of the route). Only the exact value
 * `submitted` counts; any other value, or none, is the live state.
 */
export const LIVE_STATE_HEADER = "ductus-live-state";

export const LIVE_READ_INTERVAL_MS = 1000;
function liveInterval(stableMs: number): number {
  if (stableMs >= 180_000) return 15_000;
  if (stableMs >= 30_000) return 5_000;
  return LIVE_READ_INTERVAL_MS;
}

export const LIVE_RETRY_FIRST_MS = 2000;
export const LIVE_RETRY_MAX_MS = 30_000;

/** The raw answer the transport kept: status, the two headers the reader reads, and the bytes of a 200. */
type RawAnswer = { status: number; headers: Headers; bytes: Uint8Array | null };
type LiveRoute = "live.document.get" | "teacher.work.live.get";

/** One read of the live state; `knownHash` is the hash of the document already shown. */
async function readRoute(
  operation: LiveRoute,
  documentId: string,
  knownHash: string | null,
  fetcher: Transport = browserTransport,
  baseUrl?: string,
): Promise<LiveRead> {
  let raw: RawAnswer | null = null;
  const transport: Transport = async (input, init) => {
    const headers: Record<string, string> = { ...(init?.headers as Record<string, string> | undefined) };
    if (knownHash !== null) headers["if-none-match"] = `"${knownHash}"`;
    const response = await fetcher(input, { ...init, headers, credentials: "same-origin", cache: "no-store" });
    raw = {
      status: response.status,
      headers: response.headers,
      bytes: response.status === 200 ? new Uint8Array(await response.clone().arrayBuffer()) : null,
    };
    return response;
  };
  let result: ApiResult<LiveRoute>;
  try {
    result = await createApi({ fetchImpl: transport, protocol: LIVE_PROTOCOL, ...(baseUrl === undefined ? {} : { baseUrl }) })(
      operation, { params: { documentId }, query: undefined, body: undefined },
    );
  } catch {
    return { kind: "unavailable" };
  }
  const answer = raw as RawAnswer | null;
  // Nothing went out (the contract refused the id) or the client found the answer outside the contract.
  if (answer === null) return { kind: "unavailable" };
  if (!result.ok) {
    if (answer.status === 401) return { kind: "signedOut" };
    return { kind: (answer.status === 403 && operation === "teacher.work.live.get") || answer.status === 404 ? "notFound" : "unavailable" };
  }
  if (answer.status === 204) return { kind: "empty" };
  const etag = liveDocumentDigest(answer.headers.get("etag"));
  const publication = operation === "teacher.work.live.get" ? teacherLivePublication(answer.headers)
    : { submitted: answer.headers.get(LIVE_STATE_HEADER) === "submitted" };
  if (!publication) return { kind: "unavailable" };
  switch (answer.status) {
    case 200: {
      if (etag === null || answer.bytes === null) return { kind: "unavailable" };
      // The decoded body chooses the validator. Only the exact response bytes are verified and displayed.
      const body: unknown = "body" in result ? result.body : undefined;
      const stated = !!body && typeof body === "object" && "schemaVersion" in body ? body.schemaVersion : undefined;
      // ED-OGL-POPISI: a v5 body is verified by the v5 reader only; the bytes still decide (a v4 text never reads as v5).
      const snapshot = await (stated === 5 ? verifyDocumentSnapshotV5(answer.bytes)
        : stated === 4 ? verifyDocumentSnapshotV4(answer.bytes) : verifyVersionedDocumentSnapshot(answer.bytes));
      if (!snapshot.ok || snapshot.sha256 !== etag) return { kind: "unavailable" };
      const document = snapshot.document;
      if (document.schemaVersion !== 1 && document.schemaVersion !== 3 && document.schemaVersion !== 4 && document.schemaVersion !== 5) return { kind: "unavailable" };
      return { kind: "state", hash: snapshot.sha256, document, ...publication };
    }
    // A 304 means "the document you hold": only true when one was named and it is that one.
    case 304: return knownHash !== null && etag === knownHash ? { kind: "unchanged", ...publication } : { kind: "unavailable" };
    default: return { kind: "unavailable" };
  }
}

type LiveReadArgs = [documentId: string, knownHash: string | null, fetcher?: Transport, baseUrl?: string];
export const readLiveState = (...args: LiveReadArgs) => readRoute("live.document.get", ...args);
export const readTeacherLiveState = (...args: LiveReadArgs) => readRoute("teacher.work.live.get", ...args);

export type LiveConnection = "loading" | "live" | "retrying" | "paused" | "signedOut" | "notFound";

export type LiveView = {
  /** The last document accepted from the route; kept through failures. */
  readonly document: LiveReadDocument | null;
  readonly hash: string | null;
  /** True once the route said the student has published nothing yet. */
  readonly empty: boolean;
  /** The state of this reader's own requests, never a statement about the student. */
  readonly connection: LiveConnection;
  /**
   * The shown document is the submitted revision (DAN-332, #826 PR 3): the
   * route sent exactly these bytes, or named them in a 304, as `submitted`.
   * Once true it stays: no later answer replaces the text or makes it live.
   */
  readonly submitted: boolean;
  readonly submission?: LiveSubmission;
  readonly sharedRevision?: number;
  /**
   * When this reader first accepted a document (ms, the reader's clock). The route sends no
   * time of the student's last edit, so ages are measured from receipt, never from the student.
   */
  readonly shownAt?: number | null;
  /** When this reader last saw the document change (a new hash after one was shown); null until then. */
  readonly changedAt?: number | null;
};

/** Page visibility as the reader needs it; a test passes its own. */
export type VisibilitySource = {
  isVisible(): boolean;
  subscribe(onChange: () => void): () => void;
};

export type LiveReaderOptions = {
  readonly audience?: "owner" | "teacher";
  readonly documentId: string;
  readonly onChange: (view: LiveView) => void;
  /**
   * Asked before every request: a reader whose sign-in has since ended in
   * this browser stops instead of sending a cookie that may be another
   * person's (as comments, F-093).
   */
  readonly current?: () => boolean;
  readonly fetcher?: Transport;
  /** Origin of the API; the page's own origin by default (tests). */
  readonly baseUrl?: string;
  readonly visibility?: VisibilitySource;
  /** The clock for receipt times and polling; a test passes its own. */
  readonly now?: () => number;
  readonly timers?: {
    set(run: () => void, ms: number): unknown;
    clear(handle: unknown): void;
  };
};

const documentVisibility: VisibilitySource = {
  isVisible: () => document.visibilityState === "visible",
  subscribe(onChange) {
    document.addEventListener("visibilitychange", onChange);
    window.addEventListener("focus", onChange);
    return () => {
      document.removeEventListener("visibilitychange", onChange);
      window.removeEventListener("focus", onChange);
    };
  },
};

const windowTimers = {
  set: (run: () => void, ms: number): unknown => setTimeout(run, ms),
  clear: (handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** Starts polling and returns the function that stops it for good. */
export function startLiveReader(options: LiveReaderOptions): () => void {
  const current = options.current ?? (() => true);
  const fetcher = options.fetcher ?? browserTransport;
  const visibility = options.visibility ?? documentVisibility;
  const timers = options.timers ?? windowTimers;
  const now = options.now ?? (() => Date.now());

  let view: LiveView = { document: null, hash: null, empty: false, connection: "loading", submitted: false };
  let stopped = false;
  let inFlight = false;
  let timer: unknown = null;
  let retryMs = 0;
  let stableSince: number | null = null;
  let refreshPending = false;

  const publish = (next: Partial<LiveView>) => {
    view = { ...view, ...next };
    options.onChange(view);
  };
  const terminal = () => view.connection === "signedOut" || view.connection === "notFound";

  const schedule = (ms: number) => {
    if (stopped || terminal()) return;
    if (timer !== null) timers.clear(timer);
    timer = timers.set(() => {
      timer = null;
      void tick();
    }, ms);
  };

  async function tick(): Promise<void> {
    if (stopped || terminal() || inFlight) return;
    if (!visibility.isVisible()) {
      publish({ connection: "paused" });
      return;
    }
    if (!current()) {
      publish({ document: null, hash: null, empty: false, submitted: false, submission: undefined, sharedRevision: undefined, connection: "signedOut" });
      return;
    }
    refreshPending = false;
    inFlight = true;
    const read = await (options.audience === "teacher" ? readTeacherLiveState : readLiveState)(options.documentId, view.hash, fetcher, options.baseUrl);
    inFlight = false;
    if (stopped) return;
    if (!current()) {
      publish({ document: null, hash: null, empty: false, submitted: false, submission: undefined, sharedRevision: undefined, connection: "signedOut" });
      return;
    }
    const previous = view;
    const metadata = (publication: LivePublication) => ({
      submitted: publication.submitted, submission: publication.submission, sharedRevision: publication.sharedRevision,
    });
    switch (read.kind) {
      // Once the submitted revision is shown, no answer replaces it (#826 A5);
      // only the connection is kept, so 401, 404 and the session end still clear it.
      case "state":
        retryMs = 0;
        if (view.submitted && options.audience !== "teacher") {
          if (view.connection !== "live") publish({ connection: "live" });
          break;
        }
        publish({
          document: read.document, hash: read.hash, empty: false, connection: "live", ...metadata(read),
          shownAt: view.shownAt ?? now(),
          ...(view.hash !== null && view.hash !== read.hash ? { changedAt: now() } : {}),
        });
        break;
      case "unchanged":
        retryMs = 0;
        // A3: the submitted revision is the document already shown.
        if ((options.audience === "teacher" || read.submitted) && !samePublication(view, read)) publish({ connection: "live", ...metadata(read) });
        else if (view.connection !== "live") publish({ connection: "live" });
        break;
      case "empty":
        retryMs = 0;
        if (view.submitted && options.audience !== "teacher") {
          if (view.connection !== "live") publish({ connection: "live" });
          break;
        }
        view = { document: null, hash: null, empty: true, connection: "live", submitted: false };
        options.onChange(view);
        break;
      case "signedOut":
      case "notFound":
        publish({ document: null, hash: null, empty: false, submitted: false, submission: undefined, sharedRevision: undefined, connection: read.kind });
        return;
      case "unavailable":
        stableSince = null;
        retryMs = retryMs === 0 ? LIVE_RETRY_FIRST_MS : Math.min(retryMs * 2, LIVE_RETRY_MAX_MS);
        publish({ connection: "retrying" });
        schedule(refreshPending ? 0 : retryMs);
        return;
    }
    const received = now();
    if (stableSince === null || previous.hash !== view.hash || !samePublication(previous, view)) {
      stableSince = received;
    }
    schedule(refreshPending ? 0 : liveInterval(received - stableSince));
  }

  const unsubscribe = visibility.subscribe(() => {
    if (!visibility.isVisible()) return;
    // Coalesce focus and visibility events without overlapping reads.
    stableSince = null;
    if (inFlight) refreshPending = true;
    else schedule(0);
  });
  void tick();

  return () => {
    stopped = true;
    unsubscribe();
    if (timer !== null) timers.clear(timer);
    timer = null;
  };
}
