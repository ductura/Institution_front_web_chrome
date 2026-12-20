// NTE-MER-1: overview of the Merlin exports of one assignment with an honest message for each failure.
// ASSUMED CONTRACT (no server route yet; to be replaced by the extract of the SRV task):
//   teacher.merlin-sync.get -> { items: [{ packageId, requestedAt, state, errorCode }] }
import { momentHr } from "../n12/model";
import { merlinSyncMessages as text } from "./sync.messages.hr";

export type SyncState = "queued" | "ready" | "failed" | "expired";
export type SyncErrorCode = "file_missing" | "too_large" | "storage_unavailable";
export type SyncItem = {
  readonly packageId: string;
  readonly requestedAt: string;
  readonly state: SyncState;
  readonly errorCode: SyncErrorCode | null;
};
export type SyncRead =
  | { readonly kind: "ready"; readonly items: readonly SyncItem[] }
  | { readonly kind: "session-expired" }
  | { readonly kind: "not_found" }
  | { readonly kind: "unavailable" };

const STATES: readonly string[] = ["queued", "ready", "failed", "expired"];
const CODES: readonly string[] = ["file_missing", "too_large", "storage_unavailable"];

/** Reads a body of the assumed route; whatever does not fit the shape is dropped, never guessed. */
export function parseSync(body: unknown): readonly SyncItem[] | null {
  const items = (body as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return null;
  const out: SyncItem[] = [];
  for (const raw of items) {
    const r = raw as Record<string, unknown> | null;
    if (r === null || typeof r !== "object") return null;
    if (typeof r.packageId !== "string" || typeof r.requestedAt !== "string" || typeof r.state !== "string" || !STATES.includes(r.state)) return null;
    const code = typeof r.errorCode === "string" && CODES.includes(r.errorCode) ? (r.errorCode as SyncErrorCode) : null;
    out.push({ packageId: r.packageId, requestedAt: r.requestedAt, state: r.state as SyncState, errorCode: code });
  }
  return out;
}

/** The line of one export; a failed one names its cause when the server gave a known one. */
export function syncLine(item: SyncItem): { readonly tone: "status" | "alert"; readonly text: string } {
  const when = momentHr(item.requestedAt);
  if (item.state === "failed") {
    return { tone: "alert", text: `${when}: ${item.errorCode === null ? text.failed : text.errors[item.errorCode]}` };
  }
  return { tone: "status", text: `${when}: ${text.states[item.state]}` };
}

export const hasFailure = (items: readonly SyncItem[]): boolean => items.some((i) => i.state === "failed");
