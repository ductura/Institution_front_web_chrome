import { appSwitchMessages as t } from "./messages.hr";
import type { AppRunState, SwitchChange, SwitchData, SwitchRequest } from "./read";

/** The contract's bounds (ops.app-state.put): the reason 1–1000 characters, the message 1–560 or none. */
export const REASON_MAX = 1000;
export const MESSAGE_MAX = 560;

const clock = new Intl.DateTimeFormat("hr-HR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Zagreb" });

/** A server time for people, in Zagreb; null is "never changed". */
export function when(iso: string | null): string {
  return iso === null ? t.never : clock.format(new Date(iso));
}

/** The state the button asks for: the other one. */
export function opposite(state: AppRunState): AppRunState {
  return state === "running" ? "stopped" : "running";
}

export type Draft = { reason: string; message: string };
export type DraftCheck = { kind: "ok"; request: SwitchRequest } | { kind: "invalid"; reason?: string; message?: string };

/**
 * The dialog's fields before anything is sent: the reason is trimmed and required, the message is trimmed and
 * kept only when stopping (empty is none). Too long is refused here with the bound named, never cut silently.
 */
export function checkDraft(target: AppRunState, draft: Draft): DraftCheck {
  const reason = draft.reason.trim();
  const message = target === "stopped" ? draft.message.trim() : "";
  const errors: { reason?: string; message?: string } = {};
  if (reason.length === 0) errors.reason = t.invalid.reasonMissing;
  else if ([...reason].length > REASON_MAX) errors.reason = t.invalid.reasonTooLong;
  if ([...message].length > MESSAGE_MAX) errors.message = t.invalid.messageTooLong;
  if (errors.reason !== undefined || errors.message !== undefined) return { kind: "invalid", ...errors };
  return { kind: "ok", request: { state: target, reason, message: message.length === 0 ? null : message } };
}

export type ChangeRow = { id: string; changedAt: string; state: string; reason: string; message: string; actor: string };

/** The changes newest first (by their number), as rows of the table. */
export function changeRows(changes: readonly SwitchChange[]): ChangeRow[] {
  return [...changes].sort((a, b) => b.changeId - a.changeId).map((change) => ({
    id: String(change.changeId),
    changedAt: when(change.changedAt),
    state: t.states[change.state],
    reason: change.reason,
    message: change.message ?? t.noMessage,
    actor: change.actorId,
  }));
}

/** The contract's longest list of changes (ops.app-state.get). */
const CHANGES_MAX = 50;

/** The switch after a change the server confirmed: that change is the state now and the newest of the changes. */
export function applyChange(data: SwitchData, change: SwitchChange): SwitchData {
  return {
    current: { state: change.state, message: change.message, changedAt: change.changedAt },
    changes: [change, ...data.changes.filter((one) => one.changeId !== change.changeId)].slice(0, CHANGES_MAX),
  };
}
