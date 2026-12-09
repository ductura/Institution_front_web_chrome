// Invented answers for the tools page: invented IDs only, no person, no institution of record.
import type { ToolId } from "./contract";

export const JOB_ID = "3f2b9c1e-0a4d-4e7b-9c55-1d2e3f4a5b6c";
export const OTHER_JOB_ID = "9a8b7c6d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";

export const TOOL_LIST = {
  tools: [
    { id: "connection_check", changesState: false, target: "none" },
    { id: "restart_stuck_job", changesState: true, target: "job" },
    { id: "clear_cache", changesState: true, target: "none" },
  ],
};

export function runBody(toolId: ToolId, targetId: string | null, extra: Record<string, unknown> = {}) {
  return {
    runId: "run-0001",
    toolId,
    targetId,
    outcome: "done",
    code: toolId === "connection_check" ? "all_reachable" : null,
    startedAt: "2026-12-10T08:15:00Z",
    finishedAt: "2026-12-10T08:15:02Z",
    logEntryId: "log-7f3a",
    ...extra,
  };
}
