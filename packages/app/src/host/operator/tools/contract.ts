/**
 * MI-ALATI-WEB: the provisional wire shape of the diagnostic and repair tools (MI-ALATI-SRV). The server's
 * route is not in the contract extract yet (src/client/migration-contracts.generated.json); until it is, this
 * is the smallest shape the page needs, written down under "Pretpostavke" in the PR, and replaced by the
 * extract's types when MI-ALATI-SRV lands. Parsers keep only the listed fields: whatever else an answer
 * carries (a name, an address) never reaches the page, so the network engineer sees IDs and codes only.
 *
 *   operator.tools.get       GET  operator/tools                  → { tools: ToolEntry[] }
 *   operator.tool-runs.post  POST operator/tools/{toolId}/runs    { targetId: string | null } → ToolRun
 */

/** The audited procedures the server offers (Daniel 10. 12.): check the connection, restart a stuck job, clear the cache. */
export const TOOL_IDS = ["connection_check", "restart_stuck_job", "clear_cache"] as const;
export type ToolId = (typeof TOOL_IDS)[number];

/** What a tool acts on: nothing (the whole service) or one background job named by its ID. */
export type ToolTarget = "none" | "job";
export type ToolEntry = { readonly id: ToolId; readonly changesState: boolean; readonly target: ToolTarget };

/** done: it ran and did what it says; nothing_to_do: it ran and found nothing to change; failed: it ran and did not succeed. */
export const RUN_OUTCOMES = ["done", "nothing_to_do", "failed"] as const;
export type RunOutcome = (typeof RUN_OUTCOMES)[number];

/** One run as the server confirmed it, with the entry it wrote to the log of actions. */
export type ToolRun = {
  readonly runId: string;
  readonly toolId: ToolId;
  readonly targetId: string | null;
  readonly outcome: RunOutcome;
  /** A technical code (snake case), never free text from the server. */
  readonly code: string | null;
  readonly startedAt: string;
  readonly finishedAt: string;
  readonly logEntryId: string;
};

const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const CODE = /^[a-z][a-z0-9_]{0,63}$/;
/** The background job's ID as the server issues it (a UUID); anything else is refused before any request. */
const JOB_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T => typeof value === "string" && (list as readonly string[]).includes(value);
const isInstant = (value: unknown): value is string => typeof value === "string" && value.length <= 40 && !Number.isNaN(Date.parse(value));

export function isToolId(value: unknown): value is ToolId {
  return isOneOf(TOOL_IDS, value);
}

/** A job ID typed by the engineer, trimmed and lower-cased, or null when it is not one. */
export function jobIdOf(input: string): string | null {
  const value = input.trim().toLowerCase();
  return JOB_ID.test(value) ? value : null;
}

/**
 * The list of tools, or null when the answer is not one. A tool this page does not know is left out (the page
 * cannot say what it does, so it does not offer to run it); a duplicate keeps its first entry.
 */
export function parseTools(body: unknown): ToolEntry[] | null {
  if (!isRecord(body) || !Array.isArray(body.tools)) return null;
  const tools: ToolEntry[] = [];
  for (const entry of body.tools) {
    if (!isRecord(entry) || typeof entry.changesState !== "boolean" || !isOneOf(["none", "job"] as const, entry.target)) return null;
    if (!isToolId(entry.id) || tools.some((tool) => tool.id === entry.id)) continue;
    tools.push({ id: entry.id, changesState: entry.changesState, target: entry.target });
  }
  return tools;
}

/** One confirmed run, or null when the answer is not one (then nothing is shown as done). */
export function parseRun(body: unknown, asked: { toolId: ToolId; targetId: string | null }): ToolRun | null {
  if (!isRecord(body)) return null;
  const { runId, toolId, targetId, outcome, code, startedAt, finishedAt, logEntryId } = body;
  if (typeof runId !== "string" || !ID.test(runId) || typeof logEntryId !== "string" || !ID.test(logEntryId)) return null;
  // The answer must be about the run that was asked for; another tool or another job is not this run.
  if (toolId !== asked.toolId || (targetId ?? null) !== asked.targetId) return null;
  if (!isOneOf(RUN_OUTCOMES, outcome) || !isInstant(startedAt) || !isInstant(finishedAt)) return null;
  if (code !== null && code !== undefined && (typeof code !== "string" || !CODE.test(code))) return null;
  return { runId, toolId: asked.toolId, targetId: asked.targetId, outcome, code: code ?? null, startedAt, finishedAt, logEntryId };
}
