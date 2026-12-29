// PERF-6: the only place that starts a worker (no-direct-api waives `worker` for these exact bytes). The URL is this
// origin's build file, never blob: or data:, so the page CSP `worker-src 'self'` admits it.
import type { ComputeWorker } from "../../packages/editor-core/src/editor/evidence-compute";
import type { ChecksWorker } from "../components/editor/review/checks-runner";
import type { ReplayWorker } from "./replay-record/replay-run";

export const startEvidenceWorker = (): ComputeWorker =>
  new Worker(new URL("./evidence-compute.worker.ts", import.meta.url), { type: "module" }) as unknown as ComputeWorker;

// PERF-12: the text checks, off the thread that draws the letters.
export const startChecksWorker = (): ChecksWorker =>
  new Worker(new URL("./checks.worker.ts", import.meta.url), { type: "module" }) as unknown as ChecksWorker;

// REPRO-BRZINA-WEB: the check and the replay of a whole record, off the thread that draws the page.
export const startReplayWorker = (): ReplayWorker =>
  new Worker(new URL("./replay.worker.ts", import.meta.url), { type: "module" }) as unknown as ReplayWorker;

// COPILOT-FAZA-4 (#3688): deterministic guidance, off the editor thread, no network.
export const startCopilotWorker = (): unknown =>
  new Worker(new URL("./copilot.worker.ts", import.meta.url), { type: "module" });
