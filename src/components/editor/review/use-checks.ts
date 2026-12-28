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
  const inThread = typeof Worker === "undefined";
  const here = useMemo(() => (inThread && model ? runChecks(model, enabled, { wordRange }) : null), [inThread, model, enabled, wordRange]);
  // The last answer stays shown while the next is made, so the line does not blink.
  const [found, setFound] = useState<Finding[] | undefined>(undefined);
  useEffect(() => {
    if (inThread || !model) return;
    const request = new AbortController();
    void runner().run(model, enabled, { wordRange }, slot, request.signal).then((findings) => {
      if (!request.signal.aborted) setFound(findings);
    });
    return () => request.abort();
  }, [inThread, model, enabled, wordRange, slot]);
  if (!model) return null;
  return inThread ? here : found;
}

/** The findings of the editor document `doc`, as `useChecksOf`. */
export function useChecks(doc: PmNode | null, enabled: readonly string[] | null, wordRange: CheckOptions["wordRange"], slot = "upute"): Finding[] | null | undefined {
  const model = useMemo(() => (doc ? readReviewDoc(doc) : null), [doc]);
  return useChecksOf(model, enabled, wordRange, slot);
}
