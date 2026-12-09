"use client";

// PERF-12: the findings of a settled document, from the checks worker; without a worker (tests, an old browser) they
// are made here, at once, as before.
import type { Node as PmNode } from "@tiptap/pm/model";
import { useEffect, useMemo, useState } from "react";

import { startChecksWorker } from "../../../client/evidence-worker-start";
import { runChecks, type CheckOptions, type Finding } from "./checks";
import { checksRunner, type ChecksRunner } from "./checks-runner";
import { readReviewDoc } from "./model";

let shared: ChecksRunner | null = null;
/** One worker for the tab, started on first use. */
const runner = () => (shared ??= checksRunner(startChecksWorker));

/** The findings of `doc`; `undefined` while the first answer is on its way, null without a document. */
export function useChecks(doc: PmNode | null, enabled: readonly string[] | null, wordRange: CheckOptions["wordRange"]): Finding[] | null | undefined {
  const inThread = typeof Worker === "undefined";
  const here = useMemo(() => (inThread && doc ? runChecks(readReviewDoc(doc), enabled, { wordRange }) : null), [inThread, doc, enabled, wordRange]);
  // The last answer stays shown while the next is made, so the line does not blink.
  const [found, setFound] = useState<Finding[] | undefined>(undefined);
  useEffect(() => {
    if (inThread || !doc) return;
    let live = true;
    void runner().run(readReviewDoc(doc), enabled, { wordRange }).then((findings) => { if (live) setFound(findings); });
    return () => { live = false; };
  }, [inThread, doc, enabled, wordRange]);
  if (!doc) return null;
  return inThread ? here : found;
}
