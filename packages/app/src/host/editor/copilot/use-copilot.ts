"use client";
// COP-4.2 (#3688): debounce 500 ms, requestId drops stale answers, worker
// failure turns Copilot off quietly and never blocks typing.
import { useEffect, useRef, useState } from "react";
import { loadCopilotPacks } from "./packs";
import { startCopilotWorker } from "../../../../../../src/client/evidence-worker-start";
import type { CopilotInput, CopilotOutput, ManualOverride } from "./types";
import type { CopilotRequest, CopilotResponse } from "./worker-protocol";
export const COPILOT_DEBOUNCE_MS = 500;
export type CopilotHookState =
  | { status: "off" } | { status: "loading" }
  | { status: "ready"; output: CopilotOutput } | { status: "error" };
export interface CopilotWorkerLike {
  postMessage: (m: CopilotRequest) => void;
  onmessage: ((e: { data: CopilotResponse }) => void) | null;
  terminate: () => void;
}
export function createCopilotWorker(): CopilotWorkerLike | null {
  try {
    return startCopilotWorker() as unknown as CopilotWorkerLike;
  } catch { return null; }
}
export function useCopilot(args: {
  input: CopilotInput; override: ManualOverride; mutedRuleIds: string[]; enabled: boolean;
  workerFactory?: () => CopilotWorkerLike | null;
}): CopilotHookState {
  const [state, setState] = useState<CopilotHookState>({ status: "loading" });
  const workerRef = useRef<CopilotWorkerLike | null>(null);
  const requestRef = useRef(0);
  const packsSentRef = useRef(false);
  const key = JSON.stringify([args.input, args.override, args.mutedRuleIds, args.enabled]);
  const firstRef = useRef(true);
  useEffect(() => {
    if (!args.enabled) { setState({ status: "off" }); return; }
    let cancelled = false;
    const immediate = firstRef.current;
    firstRef.current = false;
    const timer = setTimeout(() => {
      void (async () => {
        try {
          if (!workerRef.current) {
            workerRef.current = (args.workerFactory ?? createCopilotWorker)();
            if (!workerRef.current) { if (!cancelled) setState({ status: "off" }); return; }
            workerRef.current.onmessage = (e) => {
              if (e.data.requestId !== requestRef.current) return;
              if ("output" in e.data) setState({ status: "ready", output: e.data.output });
              else setState({ status: "error" });
            };
          }
          const packs = packsSentRef.current ? undefined : await loadCopilotPacks();
          if (cancelled) return;
          packsSentRef.current = true;
          requestRef.current += 1;
          workerRef.current.postMessage({ requestId: requestRef.current, input: args.input, packs, override: args.override, mutedRuleIds: args.mutedRuleIds });
        } catch { if (!cancelled) setState({ status: "error" }); }
      })();
    }, immediate ? 0 : COPILOT_DEBOUNCE_MS);
    return () => { cancelled = true; clearTimeout(timer); };
    // key carries input, override, muted and enabled as one value
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => { workerRef.current?.terminate(); workerRef.current = null; }, []);
  return state;
}
