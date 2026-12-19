/**
 * PERF-6: the pure work of saving evidence (projection, JCS, SHA-256, the replay of a segment), apart from where it
 * runs. The page runs it in its own same-origin worker (src/client/evidence-compute.worker.ts); tests, Node and every
 * failure of the worker run it on this thread. Both sides call `computeInThread`, so every byte comes from one code
 * path. The journal and the session's state never leave the main thread.
 */
import type { Node as PmNode } from "@tiptap/pm/model";

import { digestCanonicalDocumentV2, replayEvidenceSegmentsV2, type AsyncEvidenceStepReplayerV2 } from "../document/forensics/evidence-replay-v2";
import type { EvidenceSegment } from "../document/forensics/evidence-segment-v2";
import { canonicalizeJcs, type JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserEditStepsV1Replayer } from "../document/forensics/replay/edit-steps-v1-browser-replayer";
import { createBrowserAcademicReplayer, type AcademicSchemaVersion } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { tiptapToCanonical } from "./interop";
import { tiptapToCanonicalV2 } from "./interop-v2";
import { tiptapToCanonicalV3 } from "./interop-v3";
import { tiptapToCanonicalV4, tiptapToCanonicalV5 } from "./interop-v4";
import { noPause, type MainThreadPause } from "./main-thread-pause";

export type ComputeVersion = 1 | AcademicSchemaVersion;
export type DocumentDigest = { readonly canonical: string; readonly sha256: string };

export interface EvidenceCompute {
  /** The canonical form of a document's `toJSON()` and its hash; null when a block has no id of its own. */
  digest(document: unknown, version: ComputeVersion): Promise<DocumentDigest | null>;
  /** The hash of the document `segment` leaves when replayed onto `document`; null when it does not replay. */
  replay(document: JcsJsonValue, segment: EvidenceSegment): Promise<string | null>;
  canonical(value: JcsJsonValue): Promise<string>;
  /** Ends the worker; work still owed runs on this thread. */
  close(): void;
}

/** The replayer of a work's schema version, as the browser session has always chosen it. */
export function replayerFor(schemaVersion: number | undefined): () => AsyncEvidenceStepReplayerV2<PmNode> {
  return schemaVersion === 3 ? () => createBrowserAcademicReplayer(3)
    : schemaVersion === 4 ? () => createBrowserAcademicReplayer(4)
    : schemaVersion === 5 ? () => createBrowserAcademicReplayer(5)
    : createBrowserEditStepsV1Replayer;
}

class MissingBlockId extends Error {}

export function computeInThread(
  replayer: () => AsyncEvidenceStepReplayerV2<PmNode>, pause: MainThreadPause = noPause,
): EvidenceCompute {
  return {
    async digest(document, version) {
      const project =
        version === 1 ? tiptapToCanonical : version === 2 ? tiptapToCanonicalV2 : version === 3 ? tiptapToCanonicalV3 : version === 4 ? tiptapToCanonicalV4 : tiptapToCanonicalV5;
      let candidate: ReturnType<typeof project>;
      try {
        candidate = project(document, () => {
          throw new MissingBlockId();
        });
      } catch (error) {
        if (error instanceof MissingBlockId) return null;
        throw error;
      }
      if (!candidate.ok) return null;
      // PERF-2: the projection is this function's own; nothing else holds it during the pause.
      await pause();
      return digestCanonicalDocumentV2(candidate.doc as unknown as JcsJsonValue);
    },
    async replay(document, segment) {
      const result = await replayEvidenceSegmentsV2(document, [segment], replayer(), pause);
      return result.ok ? result.documentSha256 : null;
    },
    async canonical(value) {
      return canonicalizeJcs(value);
    },
    close() {},
  };
}

type Call =
  | { readonly kind: "digest"; readonly document: unknown; readonly version: ComputeVersion }
  | { readonly kind: "replay"; readonly document: JcsJsonValue; readonly segment: EvidenceSegment }
  | { readonly kind: "canonical"; readonly value: JcsJsonValue };
export type ComputeRequest = Call & { readonly id: number; readonly schemaVersion: number | undefined };
export type ComputeResponse =
  | { readonly id: number; readonly ok: true; readonly value: unknown }
  | { readonly id: number; readonly ok: false; readonly error: string };

function run(compute: EvidenceCompute, call: Call): Promise<unknown> {
  return call.kind === "digest" ? compute.digest(call.document, call.version)
    : call.kind === "replay" ? compute.replay(call.document, call.segment)
    : compute.canonical(call.value);
}

/** The worker's side: one request, one response, never a throw. */
export async function answerComputeRequest(request: ComputeRequest): Promise<ComputeResponse> {
  try {
    return { id: request.id, ok: true, value: await run(computeInThread(replayerFor(request.schemaVersion)), request) };
  } catch (error) {
    return { id: request.id, ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** What of a `Worker` the page uses; tests give a fake that answers on this thread. */
export interface ComputeWorker {
  postMessage(message: ComputeRequest): void;
  addEventListener(type: "message" | "error" | "messageerror", listener: (event: { data?: unknown }) => void): void;
  terminate(): void;
}

/** A worker silent this long is stopped; the work it owes runs on this thread. */
export const COMPUTE_WORKER_TIMEOUT_MS = 10_000;
/** PERF-8: how many silent workers are replaced by a fresh one; the next silence ends the worker for the session. */
export const COMPUTE_WORKER_RESTARTS = 2;

/** Says which kind of call got an answer that is not the worker's; never the document or an id. */
function warnUnexpectedAnswer(kind: Call["kind"]): void {
  console.warn(`The evidence worker answered a ${kind} call without a result; evidence work runs on the page from now on.`);
}

/**
 * Runs the work in a worker and falls back to `local` for good on a failure of the worker: it cannot start
 * (CSP, a missing file), it reports an error, a message cannot be copied or its answer is not a result or an error. A silent worker (one very long call on a
 * slow device) is stopped and the next call starts a fresh one, up to COMPUTE_WORKER_RESTARTS times. A failed call is
 * never half done: it runs again on this thread, so the bytes are the same either way. An error of the work itself
 * (not of the worker) comes back as the same error message the thread would throw.
 */
export function workerCompute(
  start: () => ComputeWorker, schemaVersion: number | undefined, local: EvidenceCompute,
  timer: { set(run: () => void, ms: number): unknown; clear(handle: unknown): void } = {
    set: (callback, ms) => setTimeout(callback, ms), clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  },
): EvidenceCompute {
  const pending = new Map<number, { call: Call; resolve(value: unknown): void; reject(error: Error): void; timeout: unknown }>();
  let worker: ComputeWorker | null = null;
  // No worker starts again: it failed, it could not start, it stayed silent too often, or the session closed it.
  let ended = false;
  let restarts = 0;
  let next = 0;
  const stop = (forGood: boolean) => {
    worker?.terminate();
    worker = null;
    if (forGood) ended = true;
    for (const [id, owed] of pending) {
      pending.delete(id);
      timer.clear(owed.timeout);
      run(local, owed.call).then(owed.resolve, owed.reject);
    }
  };
  const fail = () => stop(true);
  const silent = () => stop(restarts++ >= COMPUTE_WORKER_RESTARTS);
  const begin = () => {
    try {
      const started = start();
      worker = started;
      // A stopped worker's late events are not this worker's.
      started.addEventListener("message", ({ data }) => {
        if (worker !== started) return;
        const response = data as { id?: unknown; ok?: unknown; value?: unknown; error?: unknown } | null | undefined;
        const id = response?.id as number;
        const owed = pending.get(id);
        if (!owed) return;
        const failed = response?.ok === false && typeof response.error === "string" ? response.error : null;
        if (response?.ok !== true && failed === null) {
          // Not this worker's answer (other code runs under its address): the call is still owed and runs here.
          warnUnexpectedAnswer(owed.call.kind);
          fail();
          return;
        }
        pending.delete(id);
        timer.clear(owed.timeout);
        if (failed === null) owed.resolve(response?.value);
        else owed.reject(new Error(failed));
      });
      started.addEventListener("error", () => worker === started && fail());
      started.addEventListener("messageerror", () => worker === started && fail());
    } catch {
      worker = null;
      ended = true;
    }
  };
  begin();
  const call = (work: Call): Promise<unknown> => {
    if (worker === null && !ended) begin();
    if (worker === null) return run(local, work);
    const id = next++;
    return new Promise((resolve, reject) => {
      const timeout = timer.set(silent, COMPUTE_WORKER_TIMEOUT_MS);
      pending.set(id, { call: work, resolve, reject, timeout });
      try {
        worker!.postMessage({ ...work, id, schemaVersion });
      } catch {
        // A value the worker cannot take (DataCloneError) runs here; the worker stays for the next call.
        pending.delete(id);
        timer.clear(timeout);
        run(local, work).then(resolve, reject);
      }
    });
  };
  return {
    digest: (document, version) => call({ kind: "digest", document, version }) as Promise<DocumentDigest | null>,
    replay: (document, segment) => call({ kind: "replay", document, segment }) as Promise<string | null>,
    canonical: (value) => call({ kind: "canonical", value }) as Promise<string>,
    close: fail,
  };
}
