"use client";

// ED-POB-20: the faculty rules while the student writes. Only advises: nothing is blocked, and a worker that
// cannot start or fails leaves the panel without the row (the rules dialog still checks on demand).
import type { Node } from "@tiptap/pm/model";
import { useEffect, useRef, useState } from "react";

import { startChecksWorker } from "../../../../../../../src/client/evidence-worker-start";
import { coreDocOf } from "../../lekta-core";
import type { CoreDoc, CoreRules } from "../../lekta-core/types";
import type { RulesAnswer, RulesRequest } from "./rules-worker";

export type RulesWorker = {
  postMessage(request: RulesRequest): void;
  addEventListener(type: "message", listener: (event: { data: RulesAnswer }) => void): void;
  addEventListener(type: "error" | "messageerror", listener: () => void): void;
  terminate(): void;
};
type Job = { readonly doc: CoreDoc; readonly rules: CoreRules };

const startRulesWorker = () => startChecksWorker() as unknown as RulesWorker;

/** One worker, one pass at a time, and only the newest text waits for its turn. */
export function rulesRunner(start: () => RulesWorker, done: (rules: CoreRules, deviations: number | null) => void) {
  let worker: RulesWorker | null = null;
  let running: (Job & { id: number }) | null = null;
  let waiting: Job | null = null;
  let id = 0;
  let failed = false;
  const fail = () => {
    failed = true;
    worker?.terminate();
    const lost = running ?? waiting;
    running = waiting = null;
    if (lost) done(lost.rules, null);
  };
  const send = () => {
    if (failed || running || !waiting) return;
    try {
      if (!worker) {
        worker = start();
        worker.addEventListener("message", ({ data }) => {
          if (!running || data.id !== running.id) return;
          done(running.rules, data.deviations);
          running = null;
          send();
        });
        worker.addEventListener("error", fail);
        worker.addEventListener("messageerror", fail);
      }
      running = { ...waiting, id: ++id };
      waiting = null;
      worker.postMessage({ id, doc: running.doc, rules: running.rules });
    } catch {
      fail();
    }
  };
  return {
    run(job: Job) { waiting = job; send(); },
    stop() {
      worker?.terminate();
      worker = running = waiting = null;
    },
  };
}

/** The number of deviations from the faculty rules, or null while it is not known. */
export function useRulesWhileWriting(doc: Node, rules: CoreRules | null, start = startRulesWorker): number | null {
  const [result, setResult] = useState<{ rules: CoreRules; deviations: number | null } | null>(null);
  const runner = useRef<ReturnType<typeof rulesRunner> | null>(null);
  useEffect(() => {
    const own = rulesRunner(start, (checked, deviations) => setResult({ rules: checked, deviations }));
    runner.current = own;
    return () => { own.stop(); runner.current = null; };
  }, [start]);
  useEffect(() => {
    if (rules) runner.current?.run({ doc: coreDocOf(doc), rules });
  }, [doc, rules, start]);
  return rules && result?.rules === rules ? result.deviations : null;
}
