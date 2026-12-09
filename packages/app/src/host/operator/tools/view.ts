import { formatDateTime } from "@ductura/ui";

import type { ToolRun } from "./contract";
import { toolsMessages as t } from "./messages.hr";

export type ResultRow = { readonly id: string; readonly label: string; readonly value: string };

/** The confirmed run as label and value pairs: the outcome, its code, the times and the IDs; no person, no free text. */
export function resultRows(run: ToolRun): ResultRow[] {
  const rows: ResultRow[] = [
    { id: "outcome", label: t.outcome, value: t.outcomes[run.outcome] },
    { id: "code", label: t.code, value: run.code ?? t.noCode },
  ];
  if (run.targetId !== null) rows.push({ id: "target", label: t.target, value: run.targetId });
  rows.push(
    { id: "started", label: t.started, value: formatDateTime(run.startedAt, "hr") },
    { id: "finished", label: t.finished, value: formatDateTime(run.finishedAt, "hr") },
    { id: "runId", label: t.runId, value: run.runId },
    { id: "logEntry", label: t.logEntry, value: run.logEntryId },
  );
  return rows;
}
