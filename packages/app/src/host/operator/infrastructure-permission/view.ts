import { infrastructurePermissionMessages as t, withUser } from "./messages.hr";
import type { ChangeAnswer, PermissionEvent, PermissionGrant } from "./read";

/** The contract's account id (ops.infrastructure-permissions.post): a lowercase UUID. */
const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The field before anything is sent: trimmed and lowercased (a UUID's case carries nothing); anything else is refused here. */
export function checkUserId(value: string): string | null {
  const id = value.trim().toLowerCase();
  return USER_ID.test(id) ? id : null;
}

const clock = new Intl.DateTimeFormat("hr-HR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Zagreb" });

/** A server time for people, in Zagreb. */
export function when(iso: string): string {
  return clock.format(new Date(iso));
}

export type GrantRow = { id: string; userId: string; institution: string; grantedAt: string; inForce: boolean; state: string };

/** The grants in force as the server keeps them (oldest first), as rows of the table. */
export function grantRows(grants: readonly PermissionGrant[]): GrantRow[] {
  return grants.map((grant) => ({
    id: grant.permissionId,
    userId: grant.userId,
    institution: grant.institutionId,
    grantedAt: when(grant.grantedAt),
    inForce: grant.inForce,
    state: grant.inForce ? t.inForce.yes : t.inForce.no,
  }));
}

export type EventRow = { id: string; at: string; event: string; userId: string; institution: string; operator: string };

/** The log as the server keeps it (newest first), as rows of the table. */
export function eventRows(events: readonly PermissionEvent[]): EventRow[] {
  return events.map((event) => ({
    id: event.eventId,
    at: when(event.at),
    event: t.events[event.action],
    userId: event.userId,
    institution: event.institutionId,
    operator: event.operatorId,
  }));
}

/** What the page says after an answer: the confirmation of a change (or of "already so") or why it was not made. */
export function answerText(answer: ChangeAnswer): { tone: "done" | "error"; text: string } {
  if (answer.kind === "refused") return { tone: "error", text: t.refused[answer.reason] };
  if (answer.kind === "unconfirmed") return { tone: "error", text: t.unconfirmed };
  const text = answer.change === "grant"
    ? (answer.changed ? t.saved.granted : t.saved.alreadyGranted)
    : (answer.changed ? t.saved.revoked : t.saved.noneInForce);
  return { tone: "done", text: withUser(text, answer.userId) };
}
