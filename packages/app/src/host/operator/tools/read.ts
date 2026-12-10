import { parseRunAnswer, parseTools, type RunData, type ToolId, type ToolsData } from "./contract";

/** The page's read: the catalogue and the trail, or why there is nothing to show. */
export type ToolsList =
  | { kind: "ready"; data: ToolsData }
  | { kind: "not_offered" }
  | { kind: "forbidden" }
  | { kind: "unavailable" };
export type ToolsState = ToolsList | { kind: "loading" };

export type RefusedReason = "forbidden" | "not_found" | "not_runnable" | "too_many" | "failed" | "not_offered";
/** A run is shown only once the server confirms it; anything short of that is "unconfirmed", never done. */
export type RunAnswer = { kind: "confirmed"; data: RunData } | { kind: "refused"; reason: RefusedReason } | { kind: "unconfirmed" };

/** Where the page reads the tools and runs one; the page takes a source so its states run on invented answers in tests. */
export type ToolsSource = {
  readonly list: () => Promise<ToolsList>;
  /** Sent only after the confirmation in the dialog; the body is exactly { confirm: true }. */
  readonly run: (tool: ToolId) => Promise<RunAnswer>;
};

/** One answer of the server as the shared client hands it over: its status and parsed body, or none at all (0). */
export type Answer = { readonly status: number; readonly body: unknown } | { readonly status: 0 };

/** The body of a run (support.network-tool-runs.post): the confirmation and nothing else. */
export const RUN_BODY = { confirm: true } as const;

/** How the list reads: 200 with a valid answer; 403 refused; 404 or 501 the server has no such route; else unavailable. */
export function readList(answer: Answer): ToolsList {
  if (answer.status === 200 && "body" in answer) {
    const data = parseTools(answer.body);
    return data === null ? { kind: "unavailable" } : { kind: "ready", data };
  }
  if (answer.status === 403) return { kind: "forbidden" };
  if (answer.status === 404 || answer.status === 501) return { kind: "not_offered" };
  return { kind: "unavailable" };
}

/**
 * How a run reads (network-tools-v1 §1–3): 403 refused; 404 no such tool; 409 a tool the server cannot run
 * (nothing recorded); 429 more than 20 runs a minute; 503 the tool failed (recorded as failed). A 200 whose
 * body is not this finished run, any other status or no answer is "unconfirmed": the page never says it ran.
 */
export function readRun(answer: Answer, asked: ToolId): RunAnswer {
  if (answer.status === 200 && "body" in answer) {
    const data = parseRunAnswer(answer.body, asked);
    return data === null ? { kind: "unconfirmed" } : { kind: "confirmed", data };
  }
  const reasons: Readonly<Record<number, RefusedReason>> = { 403: "forbidden", 404: "not_found", 409: "not_runnable", 429: "too_many", 503: "failed", 501: "not_offered" };
  const reason = reasons[answer.status];
  return reason === undefined ? { kind: "unconfirmed" } : { kind: "refused", reason };
}

/**
 * The server's source. MI-ALATI-SRV's routes (support.network-tools.get, support.network-tool-runs.post) are
 * not in the contract extract yet, so the shared client (src/client/api.ts) cannot name them and the page sends
 * nothing: it says the server does not offer the tools yet. When the extract carries them, these two call the
 * client and read its answers through readList and readRun (TODO(ugovor MI-ALATI-SRV, Institution_server#1380)).
 */
export const serverToolsSource: ToolsSource = {
  list: async () => ({ kind: "not_offered" }),
  run: async () => ({ kind: "refused", reason: "not_offered" }),
};
