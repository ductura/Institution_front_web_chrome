/**
 * MI-ALATI-WEB: the network engineer's (and the faculty administrator's) audited tools and their trail
 * (Institution_server docs/contracts/network-tools-v1.md):
 *
 *   support.network-tools.get       GET  network-tools               → { tools, runs, truncated }
 *   support.network-tool-runs.post  POST network-tools/{tool}/runs   { confirm: true } → { run, result }
 *
 * The shared client checks each answer against the contract extract; these parsers also hold what the schema
 * does not (one card per tool, a run answer about the tool that was asked) and keep only the listed fields,
 * so IDs and numbers are all that reaches the page.
 */

/** The catalogue (Daniel 10. 12.): check the connection, clear the cache, restart a stuck job (not runnable yet). */
export const TOOL_IDS = ["connection_check", "cache_clear", "stuck_job_restart"] as const;
export type ToolId = (typeof TOOL_IDS)[number];
/** The tools the server can run; a run of the others is 409 and records nothing. */
export const RUNNABLE_TOOL_IDS = ["connection_check", "cache_clear"] as const;
export type RunnableToolId = (typeof RUNNABLE_TOOL_IDS)[number];

/** diagnostic reads the state; repair changes something of the server's own. */
/** available: the server can run it; allowed: this account may (absent on an older server, which then decides at the run). */
export type ToolEntry = { readonly tool: ToolId; readonly kind: "diagnostic" | "repair"; readonly available: boolean; readonly allowed?: boolean };

/** One run of the trail: IDs, times, outcome and one number; null outcome = not finished (or the server stopped). */
export type ToolRun = {
  readonly runId: string;
  readonly tool: RunnableToolId;
  /** The internal ID of the account that ran it; never a name. */
  readonly actorId: string;
  readonly startedAt: string;
  readonly finishedAt: string | null;
  readonly outcome: "completed" | "failed" | null;
  /** Unreachable databases for connection_check, entries emptied for cache_clear; null until finished or when failed. */
  readonly resultCount: number | null;
};

export const CHECK_COMPONENTS = ["main_database", "logs_database", "legal_database"] as const;
export type CheckComponent = (typeof CHECK_COMPONENTS)[number];
export type CheckState = "ok" | "unreachable" | "not_configured";
export const CACHES = ["session_idle_limits"] as const;
export type CacheName = (typeof CACHES)[number];

export type ToolResult =
  | { readonly tool: "connection_check"; readonly checks: readonly { component: CheckComponent; state: CheckState }[]; readonly latencyMs: number }
  | { readonly tool: "cache_clear"; readonly cleared: readonly { cache: CacheName; entries: number }[] };

export type ToolsData = { readonly tools: ToolEntry[]; readonly runs: ToolRun[]; readonly truncated: boolean };
export type RunData = { readonly run: ToolRun; readonly result: ToolResult };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const MAX_COUNT = 1_000_000_000;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T => typeof value === "string" && (list as readonly string[]).includes(value);
const isInstant = (value: unknown): value is string => typeof value === "string" && INSTANT.test(value) && !Number.isNaN(Date.parse(value));
const isCount = (value: unknown, max = MAX_COUNT): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;

export function isToolId(value: unknown): value is ToolId {
  return isOneOf(TOOL_IDS, value);
}

function parseRun(value: unknown): ToolRun | null {
  if (!isRecord(value)) return null;
  const { runId, tool, actorId, startedAt, finishedAt, outcome, resultCount } = value;
  if (typeof runId !== "string" || !UUID.test(runId) || typeof actorId !== "string" || !UUID.test(actorId)) return null;
  if (!isOneOf(RUNNABLE_TOOL_IDS, tool) || !isInstant(startedAt)) return null;
  if (finishedAt !== null && !isInstant(finishedAt)) return null;
  if (outcome !== null && !isOneOf(["completed", "failed"] as const, outcome)) return null;
  if (resultCount !== null && !isCount(resultCount)) return null;
  return { runId, tool, actorId, startedAt, finishedAt, outcome, resultCount };
}

function parseResult(value: unknown): ToolResult | null {
  if (!isRecord(value)) return null;
  if (value.tool === "connection_check") {
    if (!Array.isArray(value.checks) || value.checks.length !== CHECK_COMPONENTS.length || !isCount(value.latencyMs, 60_000)) return null;
    const checks: { component: CheckComponent; state: CheckState }[] = [];
    for (const check of value.checks) {
      if (!isRecord(check) || !isOneOf(CHECK_COMPONENTS, check.component) || !isOneOf(["ok", "unreachable", "not_configured"] as const, check.state)) return null;
      checks.push({ component: check.component, state: check.state });
    }
    return { tool: "connection_check", checks, latencyMs: value.latencyMs };
  }
  if (value.tool === "cache_clear") {
    if (!Array.isArray(value.cleared) || value.cleared.length !== CACHES.length) return null;
    const cleared: { cache: CacheName; entries: number }[] = [];
    for (const entry of value.cleared) {
      if (!isRecord(entry) || !isOneOf(CACHES, entry.cache) || !isCount(entry.entries)) return null;
      cleared.push({ cache: entry.cache, entries: entry.entries });
    }
    return { tool: "cache_clear", cleared };
  }
  return null;
}

/** The catalogue and the trail, or null when the answer is not one (then it is "unavailable", never an empty page). */
export function parseTools(body: unknown): ToolsData | null {
  if (!isRecord(body) || !Array.isArray(body.tools) || !Array.isArray(body.runs) || typeof body.truncated !== "boolean") return null;
  const tools: ToolEntry[] = [];
  for (const entry of body.tools) {
    if (!isRecord(entry) || !isToolId(entry.tool) || !isOneOf(["diagnostic", "repair"] as const, entry.kind) || typeof entry.available !== "boolean") return null;
    if (entry.allowed !== undefined && typeof entry.allowed !== "boolean") return null;
    if (tools.some((known) => known.tool === entry.tool)) return null;
    tools.push({ tool: entry.tool, kind: entry.kind, available: entry.available, ...(entry.allowed === undefined ? {} : { allowed: entry.allowed }) });
  }
  const runs: ToolRun[] = [];
  for (const entry of body.runs) {
    const run = parseRun(entry);
    if (run === null) return null;
    runs.push(run);
  }
  return { tools, runs, truncated: body.truncated };
}

/** One finished run with what the tool found or did, about the tool that was asked; else null (nothing is shown as done). */
export function parseRunAnswer(body: unknown, asked: ToolId): RunData | null {
  if (!isRecord(body)) return null;
  const run = parseRun(body.run);
  const result = parseResult(body.result);
  if (run === null || result === null || run.tool !== asked || result.tool !== asked) return null;
  // A 200 is a finished run; one without an outcome or an end is not a confirmation.
  if (run.outcome === null || run.finishedAt === null) return null;
  return { run, result };
}
