// The bell's archive as one state model (WEB-OBAV-ARHIVA-KLIJENT): what the server confirmed,
// the changes of the person still on their way, and a version that orders both against the reads.
//
// - confirmed: the lists and the muted kinds as the server last confirmed them; a change enters it
//   only on the server's success answer, never on a guess.
// - pending: the changes still waiting for the server, in the order the person made them.
// - version: every local change and every confirmation raises it. A read remembers the version at
//   its start; a confirmation newer than that read stays over what the read brings, and a read that
//   started before an already applied read is dropped.
// - the screen is confirmed + pending (viewOf); a failed change only leaves pending, so the screen
//   falls back to the last confirmed state.

import type { InboxItem, InboxRead } from "./inbox";
import { applyReads, INITIAL, type NotificationsState } from "./notifications-state";

export type ArchiveFields = { readonly archivedAt: string | null; readonly snoozedUntil: string | null };

export type PendingChange =
  | { readonly kind: "archive"; readonly id: string; readonly fields: ArchiveFields }
  | { readonly kind: "mute"; readonly server: string; readonly muted: boolean };

type Confirmed = Partial<Pick<InboxItem, "archivedAt" | "snoozedUntil" | "readAt">>;

export type ArchiveModel = {
  readonly confirmed: NotificationsState;
  readonly version: number;
  /** The ticket of the last read applied; an older read that lands later is dropped. */
  readonly readTicket: number;
  /** Fields the server confirmed for a line through a change of this visit, with the version of that confirmation. */
  readonly local: ReadonlyMap<string, { readonly fields: Confirmed; readonly version: number }>;
  /** The version of the last confirmation of the muted kinds (-1: none yet). */
  readonly mutedVersion: number;
  readonly pending: readonly { readonly ticket: number; readonly change: PendingChange }[];
};

export const START: ArchiveModel = { confirmed: INITIAL, version: 0, readTicket: -1, local: new Map(), mutedVersion: -1, pending: [] };

/** A read starts: it remembers the version it saw and gets its own ticket. */
export type ReadStart = { readonly since: number; readonly ticket: number };

/** A change of the person shows at once and waits for the server. */
export function begin(model: ArchiveModel, ticket: number, change: PendingChange): ArchiveModel {
  return { ...model, version: model.version + 1, pending: [...model.pending, { ticket, change }] };
}

const withoutTicket = (model: ArchiveModel, ticket: number) => model.pending.filter((p) => p.ticket !== ticket);

const confirmLine = (model: ArchiveModel, id: string, fields: Confirmed, version: number): Pick<ArchiveModel, "confirmed" | "local"> => {
  const local = new Map(model.local);
  local.set(id, { fields: { ...local.get(id)?.fields, ...fields }, version });
  return { confirmed: { ...model.confirmed, items: model.confirmed.items.map((n) => (n.id === id ? { ...n, ...fields } : n)) }, local };
};

/** The server answered an archive step: on success its fields are confirmed; on failure only the waiting change goes. */
export function settleArchive(model: ArchiveModel, ticket: number, done: boolean): ArchiveModel {
  const entry = model.pending.find((p) => p.ticket === ticket);
  const pending = withoutTicket(model, ticket);
  if (!done || entry === undefined || entry.change.kind !== "archive") return { ...model, pending };
  const version = model.version + 1;
  return { ...model, ...confirmLine(model, entry.change.id, entry.change.fields, version), version, pending };
}

/** The server answered a change of the muted kinds with the set it keeps (null: not done). */
export function settleMute(model: ArchiveModel, ticket: number, kept: readonly string[] | null): ArchiveModel {
  const pending = withoutTicket(model, ticket);
  if (kept === null) return { ...model, pending };
  const version = model.version + 1;
  return { ...model, confirmed: { ...model.confirmed, muted: kept }, mutedVersion: version, version, pending };
}

/** The server confirmed that a line is read. */
export function confirmRead(model: ArchiveModel, id: string, readAt: string): ArchiveModel {
  const line = model.confirmed.items.find((n) => n.id === id);
  if (line === undefined || line.readAt !== null) return model;
  const version = model.version + 1;
  return { ...model, ...confirmLine(model, id, { readAt }, version), version };
}

/**
 * A read of the lists and the muted kinds landed. A read older than one already applied changes nothing.
 * What the server confirmed after this read started stays over it; muted kinds that failed to read
 * (null) or were confirmed after it started keep the last confirmed set.
 */
export function applyServerRead(
  model: ArchiveModel, start: ReadStart, main: InboxRead, questionnaires: InboxRead, mentorship: InboxRead, muted: readonly string[] | null,
  workEvents: InboxRead = { kind: "unavailable" }, announcements: InboxRead = { kind: "unavailable" }, retention: InboxRead = { kind: "unavailable" },
  digest: InboxRead = { kind: "unavailable" }, messages: InboxRead = { kind: "unavailable" },
  grades: InboxRead = { kind: "unavailable" },
): ArchiveModel {
  if (start.ticket < model.readTicket) return model;
  const read = applyReads(model.confirmed, main, questionnaires, mentorship, workEvents, announcements, retention, digest, messages, grades);
  const local = new Map([...model.local].filter(([, entry]) => entry.version > start.since));
  const items = read.items.map((n) => {
    const fields = local.get(n.id)?.fields;
    if (fields === undefined) return n;
    // The server's own moment of reading wins over the browser's.
    return { ...n, ...fields, readAt: n.readAt ?? fields.readAt ?? null };
  });
  const keepMuted = muted === null || model.mutedVersion > start.since;
  return {
    ...model,
    confirmed: { ...read, items, muted: keepMuted ? model.confirmed.muted : muted },
    readTicket: start.ticket,
    local,
  };
}

/** What the screen shows: the confirmed state with the waiting changes on top, in the order they were made. */
export function viewOf(model: ArchiveModel): NotificationsState {
  if (model.pending.length === 0) return model.confirmed;
  let items = model.confirmed.items;
  let muted = model.confirmed.muted;
  for (const { change } of model.pending) {
    if (change.kind === "archive") items = items.map((n) => (n.id === change.id ? { ...n, ...change.fields } : n));
    else muted = change.muted ? [...new Set([...muted, change.server])] : muted.filter((k) => k !== change.server);
  }
  return { ...model.confirmed, items, muted };
}
