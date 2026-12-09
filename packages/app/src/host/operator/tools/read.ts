import { parseRun, parseTools, type ToolEntry, type ToolId, type ToolRun } from "./contract";

/** The list as the page shows it: the tools, or why there are none to show. */
export type ToolsList =
  | { kind: "ready"; tools: ToolEntry[] }
  | { kind: "not_offered" }
  | { kind: "forbidden" }
  | { kind: "unavailable" };
export type ToolsState = ToolsList | { kind: "loading" };

export type RefusedReason = "forbidden" | "not_found" | "busy" | "invalid_target" | "not_offered";
/** A run is shown only once the server confirms it; anything short of that is "unconfirmed", never done. */
export type RunAnswer = { kind: "confirmed"; run: ToolRun } | { kind: "refused"; reason: RefusedReason } | { kind: "unconfirmed" };

/** Where the page reads the tools and runs one; the page takes a source so its states run on invented answers in tests. */
export type ToolsSource = {
  readonly list: () => Promise<ToolsList>;
  readonly run: (toolId: ToolId, targetId: string | null) => Promise<RunAnswer>;
};

/** One answer of the server as the shared client hands it over: its status and parsed body (or a failure to reach it). */
export type Answer = { readonly status: number; readonly body: unknown } | { readonly status: 0 };

/** How a list answer reads: 200 with a valid list; 403 refused; 404 or 501 the server has no tools; else unavailable. */
export function readList(answer: Answer): ToolsList {
  if (answer.status === 200 && "body" in answer) {
    const tools = parseTools(answer.body);
    return tools === null ? { kind: "unavailable" } : { kind: "ready", tools };
  }
  if (answer.status === 403) return { kind: "forbidden" };
  if (answer.status === 404 || answer.status === 501) return { kind: "not_offered" };
  return { kind: "unavailable" };
}

/**
 * How a run answer reads. 404 is "no such tool or job" for a job of another institution too (another's is
 * absent, never "forbidden"); 409 the tool is already running; 422 the target is not one; 501 not offered.
 * A 200 whose body is not this run, a 5xx or no answer at all is "unconfirmed": the page never says it ran.
 */
export function readRun(answer: Answer, asked: { toolId: ToolId; targetId: string | null }): RunAnswer {
  if (answer.status === 200 && "body" in answer) {
    const run = parseRun(answer.body, asked);
    return run === null ? { kind: "unconfirmed" } : { kind: "confirmed", run };
  }
  const reasons: Readonly<Record<number, RefusedReason>> = { 403: "forbidden", 404: "not_found", 409: "busy", 422: "invalid_target", 501: "not_offered" };
  const reason = reasons[answer.status];
  return reason === undefined ? { kind: "unconfirmed" } : { kind: "refused", reason };
}

/**
 * The server's source. MI-ALATI-SRV's routes are not in the contract extract yet, so the shared client
 * (src/client/api.ts) cannot name them and the page sends nothing: it says the server does not offer the
 * tools yet. When the extract carries operator.tools.get and operator.tool-runs.post, these two read the
 * client's answers through readList and readRun (TODO(ugovor MI-ALATI-SRV)).
 */
export const serverToolsSource: ToolsSource = {
  list: async () => ({ kind: "not_offered" }),
  run: async () => ({ kind: "refused", reason: "not_offered" }),
};
