"use client";

// PERF-12: the findings of a document, from the checks worker; without a worker (tests, an old browser) they are made
// here, at once, as before. PERF-12B: the Pregled and Sitnice cards use it too, each in its own slot, so a run of one
// card never waits behind the stale runs of another.
import type { Node as PmNode } from "@tiptap/pm/model";
import { useEffect, useMemo, useState } from "react";

import { startChecksWorker } from "../../../client/evidence-worker-start";
import { runChecks, type CheckOptions, type Finding } from "./checks";
import { checksRunner, type ChecksRunner } from "./checks-runner";
import { readReviewDoc, type ReviewDoc } from "./model";

let shared: ChecksRunner | null = null;
/** One worker for the tab, started on first use. */
const runner = () => (shared ??= checksRunner(startChecksWorker));

/** The findings of `model`; `undefined` while the first answer is on its way, null without a document. */
export function useChecksOf(
  model: ReviewDoc | null,
  enabled: readonly string[] | null,
  wordRange: CheckOptions["wordRange"],
  slot: string,
): Finding[] | null | undefined {
  const result = useCheckResult(model, enabled, wordRange, slot);
  return model ? result?.findings : null;
}

type Answer = { model: ReviewDoc; findings: Finding[] };

/** Keep the model paired with its answer while a newer one is pending. */
export function useCheckResult(
  model: ReviewDoc | null,
  enabled: readonly string[] | null,
  wordRange: CheckOptions["wordRange"],
  slot: string,
  paused = false,
  abstractMax: CheckOptions["abstractMax"] = null,
): Answer | undefined {
  const inThread = typeof Worker === "undefined";
  const here = useMemo(() => (inThread && model ? { model, findings: runChecks(model, enabled, { wordRange, abstractMax }) } : undefined), [inThread, model, enabled, wordRange, abstractMax]);
  // The last answer stays shown while the next is made, so the line does not blink.
  const [found, setFound] = useState<Answer | undefined>(undefined);
  useEffect(() => {
    if (inThread || !model || paused) return;
    const request = new AbortController();
    void runner().run(model, enabled, { wordRange, abstractMax }, slot, request.signal).then((findings) => {
      if (!request.signal.aborted) setFound({ model, findings });
    });
    return () => request.abort();
  }, [inThread, model, enabled, wordRange, abstractMax, slot, paused]);
  return inThread ? here : found;
}

/** The findings of the editor document `doc`, as `useChecksOf`. */
export function useChecks(doc: PmNode | null, enabled: readonly string[] | null, wordRange: CheckOptions["wordRange"], slot = "upute", abstractMax: CheckOptions["abstractMax"] = null): Finding[] | null | undefined {
  const model = useMemo(() => (doc ? readReviewDoc(doc) : null), [doc]);
  const result = useCheckResult(model, enabled, wordRange, slot, false, abstractMax);
  return model ? result?.findings : null;
}
