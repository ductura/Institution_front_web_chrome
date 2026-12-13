import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

const READ = "ops.app-state.get";
const SWITCH = "ops.app-state.put";

export type SwitchData = Extract<ApiResult<typeof READ>, { ok: true }>["body"];
export type SwitchChange = SwitchData["changes"][number];
export type AppRunState = SwitchData["current"]["state"];

/** The page's read: the switch and its newest changes, or why there is nothing to show. */
export type SwitchRead = { kind: "ready"; data: SwitchData } | { kind: "forbidden" } | { kind: "unavailable" };
export type SwitchState = SwitchRead | { kind: "loading" };

/** What the operator asks for: the state, the reason for the log and, when stopping, the text of the entry screen. */
export type SwitchRequest = { state: AppRunState; reason: string; message: string | null };

export type RefusedReason = "forbidden" | "conflict" | "invalid" | "unavailable";
/** A change is shown only once the server confirms it; anything short of that is "unconfirmed", never done. */
export type SwitchAnswer = { kind: "confirmed"; change: SwitchChange } | { kind: "refused"; reason: RefusedReason } | { kind: "unconfirmed" };

/** Where the page reads and flips the switch; the page takes a source so its states run on invented answers in tests. */
export type SwitchSource = {
  readonly read: () => Promise<SwitchRead>;
  /** Sent only after the confirmation in the dialog, with a reason that is not empty. */
  readonly flip: (request: SwitchRequest) => Promise<SwitchAnswer>;
};

const none = { params: undefined, query: undefined } as const;

/** OPER-PREKIDAC: one read through the shared client. 403 is refused (not the operator); anything else short of 200 is unavailable. */
export async function readSwitch(options?: ApiOptions): Promise<SwitchRead> {
  try {
    const result = await createApi(options)(READ, { ...none, body: undefined });
    if (result.ok) return { kind: "ready", data: result.body };
    return result.status === 403 ? { kind: "forbidden" } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

/**
 * OPER-PREKIDAC: flips the one switch of the whole system. The body carries the message only when stopping and
 * only when there is one. 403 `forbidden` is the refusal of the account; any other 403 is the mutation guard
 * (origin) and, like a missing answer, never reads as done. 409 the store refused the change (it is logged too).
 */
export async function flipSwitch(request: SwitchRequest, options?: ApiOptions): Promise<SwitchAnswer> {
  const body = request.state === "stopped" && request.message !== null
    ? { state: request.state, reason: request.reason, message: request.message }
    : { state: request.state, reason: request.reason };
  try {
    const result = await createApi(options)(SWITCH, { ...none, body });
    if (result.ok) return result.body.change.state === request.state ? { kind: "confirmed", change: result.body.change } : { kind: "unconfirmed" };
    if (result.status === 403 && result.code === "forbidden") return { kind: "refused", reason: "forbidden" };
    if (result.status === 409) return { kind: "refused", reason: "conflict" };
    if (result.status === 422) return { kind: "refused", reason: "invalid" };
    if (result.status === 503) return { kind: "refused", reason: "unavailable" };
  } catch {
    return { kind: "unconfirmed" };
  }
  return { kind: "unconfirmed" };
}

export const serverSwitchSource: SwitchSource = { read: () => readSwitch(), flip: (request) => flipSwitch(request) };
