import { DEFAULT_STAMP, type Stamp } from "../../settings/region/region";
import type { ToolResult, ToolRun } from "./contract";
import { toolsMessages as t } from "./messages.hr";

export type ResultRow = { readonly id: string; readonly label: string; readonly value: string };

/** What the tool found or did, as label and value pairs; numbers and states only, no person, no free text. */
export function resultRows(result: ToolResult): ResultRow[] {
  if (result.tool === "connection_check") {
    return [
      ...result.checks.map((check) => ({ id: check.component, label: t.components[check.component], value: t.states[check.state] })),
      { id: "latency", label: t.latency, value: t.milliseconds(result.latencyMs) },
    ];
  }
  return result.cleared.map((entry) => ({ id: entry.cache, label: t.cacheLabels[entry.cache], value: t.entries(entry.entries) }));
}

/** One run of the trail in words: a run without an outcome is "not finished", never done. */
export type TrailRow = { readonly id: string; readonly started: string; readonly tool: string; readonly actor: string; readonly outcome: string; readonly count: string };

export function trailRow(run: ToolRun, stamp: Stamp = DEFAULT_STAMP): TrailRow {
  return {
    id: run.runId,
    started: stamp.dateTime(run.startedAt),
    tool: t.tools[run.tool].name,
    actor: run.actorId,
    outcome: run.outcome === null ? t.outcomes.open : t.outcomes[run.outcome],
    count: run.resultCount === null ? t.noCount : t.countOf[run.tool](run.resultCount),
  };
}
