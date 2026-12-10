// Invented answers for the tools page (shape of Institution_server#1380, network-tools-v1): invented IDs only.
import type { RunnableToolId } from "./contract";

export const ACTOR_ID = "0b6d6f1e-3c1a-4f7e-9a51-2f4a7d3c9e10";
export const RUN_ID = "3f2b9c1e-0a4d-4e7b-9c55-1d2e3f4a5b6c";
export const OLD_RUN_ID = "9a8b7c6d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";

export const CATALOGUE = [
  { tool: "connection_check", kind: "diagnostic", available: true },
  { tool: "cache_clear", kind: "repair", available: true },
  { tool: "stuck_job_restart", kind: "repair", available: false },
];

export function run(tool: RunnableToolId, extra: Record<string, unknown> = {}) {
  return {
    runId: RUN_ID,
    tool,
    actorId: ACTOR_ID,
    startedAt: "2026-12-10T08:15:00.000Z",
    finishedAt: "2026-12-10T08:15:02.000Z",
    outcome: "completed",
    resultCount: tool === "connection_check" ? 1 : 4,
    ...extra,
  };
}

export const OLD_RUN = { ...run("cache_clear"), runId: OLD_RUN_ID, finishedAt: null, outcome: null, resultCount: null };

export function list(runs: unknown[] = [OLD_RUN], extra: Record<string, unknown> = {}) {
  return { tools: CATALOGUE, runs, truncated: false, ...extra };
}

export function result(tool: RunnableToolId) {
  return tool === "connection_check"
    ? { tool, checks: [{ component: "main_database", state: "ok" }, { component: "logs_database", state: "unreachable" }, { component: "legal_database", state: "not_configured" }], latencyMs: 412 }
    : { tool, cleared: [{ cache: "session_idle_limits", entries: 4 }] };
}

export function runAnswer(tool: RunnableToolId, extra: Record<string, unknown> = {}) {
  return { run: run(tool), result: result(tool), ...extra };
}
