// PERF-6: the only place that starts a worker (no-direct-api waives `worker` for these exact bytes). The URL is this
// origin's build file, never blob: or data:, so the page CSP `worker-src 'self'` admits it.
import type { ComputeWorker } from "../../packages/editor-core/src/editor/evidence-compute";

export const startEvidenceWorker = (): ComputeWorker =>
  new Worker(new URL("./evidence-compute.worker.ts", import.meta.url), { type: "module" }) as unknown as ComputeWorker;
