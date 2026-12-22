// Pure rules of the teacher's direct edits (WEB-1703, ARH-E6; plan M6.4, D-34). An edit is a
// suggestion on a quote of the work; while the student allows direct edits the student's editor
// applies it. Every doubt locks: an unread setting leaves the field closed, and the setting is read
// again right before a send. The server has no key for a repeated send, so a lost answer is settled
// from the list of suggestions and never by sending the same edit again.
import { isTextAnchorInput, type TextAnchor } from "@/domain/collaboration";
import {
  directEditBadge,
  type DirectEditPort,
  type DirectEditRead,
} from "../../student/direct-edit-setting/model";
import { directEditMessages as text } from "./messages.hr";

export { directEditBadge };

export const EDIT_TEXT_MAX = 2000;
/** How many already decided edits the list keeps under the waiting ones. */
export const DECIDED_SHOWN = 5;

export type EditAccess =
  | { readonly kind: "open" }
  | { readonly kind: "locked"; readonly reason: "off" | "revoked" | "unavailable" | "signedOut" | "noAccess" };

/** The marked quote and the text that replaces it; an empty text removes the quote. */
export type TeacherEdit = { readonly anchor: TextAnchor; readonly text: string };

export type SentEdit = TeacherEdit & {
  readonly id: string;
  readonly state: "pending" | "accepted" | "rejected";
  readonly own: boolean;
};

export type EditList =
  | { readonly kind: "ready"; readonly rows: readonly SentEdit[] }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

/** What one request said: `unknown` may or may not have reached the server. */
export type EditSend =
  | { readonly kind: "sent"; readonly id: string }
  | { readonly kind: "signedOut" | "stale" | "noAccess" | "rejected" | "unknown" };

export type TeacherEditResult =
  /** The server holds it; `access` is the setting read after the send. */
  | { readonly kind: "sent"; readonly id: string; readonly access: EditAccess }
  /** The list already holds the same edit, so nothing was sent now. */
  | { readonly kind: "already" }
  | { readonly kind: "revoked" | "signedOut" | "stale" | "noAccess" | "rejected" }
  /** The setting or the list could not be read, so nothing was sent. */
  | { readonly kind: "unread" }
  /** Nobody knows whether it was sent; `before` names the edits that were there before it. */
  | { readonly kind: "unknown"; readonly before: readonly string[] };

export type SentCheck = "sent" | "absent" | "unknown" | "signedOut";

export interface TeacherEditPort extends DirectEditPort {
  /** Every suggestion on the work, oldest first. */
  list(documentId: string): Promise<EditList>;
  /** Sends the edit once; it never repeats a request by itself. */
  submitEdit(documentId: string, edit: TeacherEdit): Promise<EditSend>;
}

/** A piece of the work and who wrote it; the teacher's pieces carry the mark. */
export type MarkedSegment = { readonly author: "student" | "teacher"; readonly text: string };

/** What the setting allows. Anything but an explicit "on" keeps the field locked. */
export function accessFrom(read: DirectEditRead): EditAccess {
  if (read.kind === "signedOut") return { kind: "locked", reason: "signedOut" };
  if (read.kind !== "ready") return { kind: "locked", reason: "unavailable" };
  return read.state.enabled ? { kind: "open" } : { kind: "locked", reason: "off" };
}

export function accessNote(access: EditAccess): string {
  if (access.kind === "open") return text.open;
  switch (access.reason) {
    case "off": return text.locked;
    case "revoked": return text.revoked;
    case "signedOut": return text.signedOut;
    case "unavailable": return text.unavailable;
    case "noAccess": return text.noAccess;
  }
}

/** The access after a send: a revocation, a lost relation or an expired session locks at once. */
export function accessAfter(previous: EditAccess, result: TeacherEditResult): EditAccess {
  switch (result.kind) {
    case "sent": return result.access;
    case "revoked":
    case "signedOut":
    case "noAccess": return { kind: "locked", reason: result.kind };
    default: return previous;
  }
}

/** Why the text cannot be sent, or null. The limits of the server's own check. */
export function editError(edit: TeacherEdit): string | null {
  const value = edit.text.normalize("NFC");
  if (/[\r\n]/u.test(value)) return text.oneParagraph;
  if (/[\p{Cc}\u202A-\u202E\u2066-\u2069]/u.test(value)) return text.badCharacters;
  if ([...value].length > EDIT_TEXT_MAX) return text.tooLong;
  return null;
}

/** The edit as it is sent, or null when it changes nothing or the server would refuse it. */
export function sendable(edit: TeacherEdit): TeacherEdit | null {
  const { anchor } = edit;
  const value = edit.text.normalize("NFC");
  if (!isTextAnchorInput(anchor) || anchor.endHint - anchor.startHint !== anchor.quote.length) return null;
  if (editError(edit) !== null || value === anchor.quote) return null;
  return { anchor, text: value };
}

const ANCHOR_FIELDS = ["nodeId", "quote", "prefix", "suffix", "startHint", "endHint"] as const;

export function sameEdit(a: TeacherEdit, b: TeacherEdit): boolean {
  return a.text === b.text && ANCHOR_FIELDS.every((key) => a.anchor[key] === b.anchor[key]);
}

async function readAccess(port: TeacherEditPort, documentId: string): Promise<EditAccess> {
  try {
    return accessFrom(await port.read(documentId));
  } catch {
    return { kind: "locked", reason: "unavailable" };
  }
}

export async function readEdits(port: TeacherEditPort, documentId: string): Promise<EditList> {
  try {
    return await port.list(documentId);
  } catch {
    return { kind: "unavailable" };
  }
}

/** The teacher's own copy of `edit` that was not there before it was sent. */
function arrived(rows: readonly SentEdit[], edit: TeacherEdit, before: readonly string[]): SentEdit | undefined {
  return rows.find((row) => row.own && !before.includes(row.id) && sameEdit(row, edit));
}

/**
 * Sends the edit at most once, and only while the setting read right now allows it. `before` comes
 * from an earlier `unknown` of the same edit: when the list shows that one arrived, nothing is sent.
 */
export async function submitTeacherEdit(
  port: TeacherEditPort,
  documentId: string,
  access: EditAccess,
  draft: TeacherEdit,
  before?: readonly string[],
): Promise<TeacherEditResult> {
  const edit = sendable(draft);
  if (access.kind !== "open" || edit === null) return { kind: "rejected" };

  const now = await readAccess(port, documentId);
  if (now.kind === "locked") {
    if (now.reason === "signedOut") return { kind: "signedOut" };
    return { kind: now.reason === "off" ? "revoked" : "unread" };
  }
  const list = await readEdits(port, documentId);
  if (list.kind !== "ready") return { kind: list.kind === "signedOut" ? "signedOut" : "unread" };
  if (before && arrived(list.rows, edit, before)) return { kind: "already" };
  if (list.rows.some((row) => row.own && row.state === "pending" && sameEdit(row, edit))) return { kind: "already" };

  const known = before ?? list.rows.map((row) => row.id);
  let answer: EditSend;
  try {
    answer = await port.submitEdit(documentId, edit);
  } catch {
    answer = { kind: "unknown" };
  }
  if (answer.kind !== "sent" && answer.kind !== "unknown") return { kind: answer.kind };

  // The list is the proof: it must hold the edit under the id the answer named.
  const after = await readEdits(port, documentId);
  let id = answer.kind === "sent" ? answer.id : null;
  if (after.kind === "ready") {
    const row = id === null ? arrived(after.rows, edit, known) : after.rows.find((r) => r.id === id && sameEdit(r, edit));
    id = row?.id ?? null;
  }
  if (id === null) return { kind: "unknown", before: known };
  return { kind: "sent", id, access: await readAccess(port, documentId) };
}

/** Looks for an edit whose send ended `unknown`. It only reads. */
export async function checkSent(
  port: TeacherEditPort, documentId: string, draft: TeacherEdit, before: readonly string[],
): Promise<SentCheck> {
  const list = await readEdits(port, documentId);
  if (list.kind !== "ready") return list.kind === "signedOut" ? "signedOut" : "unknown";
  return arrived(list.rows, sendable(draft) ?? draft, before) ? "sent" : "absent";
}

export function editMessage(result: TeacherEditResult): string {
  switch (result.kind) {
    case "sent":
      if (result.access.kind === "open") return text.sent;
      return result.access.reason === "off" ? text.sentRevoked : text.sentUnverified;
    case "already": return text.already;
    case "revoked": return text.revoked;
    case "signedOut": return text.signedOut;
    case "stale": return text.stale;
    case "noAccess": return text.noAccess;
    case "rejected": return text.failed;
    case "unread": return text.unread;
    case "unknown": return text.unknown;
  }
}

export type EditRow = { readonly id: string; readonly name: string; readonly state: string; readonly meta?: string };

/**
 * The teacher's own edits, newest first: all that wait and the last few decided. A waiting edit is
 * applied by itself only while the setting is on; with it off the student decides. `locate` says
 * whether the quote is still in the shown text (absent: not known, so nothing is called outdated).
 */
export function editRows(
  rows: readonly SentEdit[], access: EditAccess, locate?: (anchor: TextAnchor) => boolean,
): EditRow[] {
  let decided = 0;
  const shown = [...rows].reverse().filter((row) => row.own && (row.state === "pending" || ++decided <= DECIDED_SHOWN));
  return shown.map((row) => {
    const name = row.text === "" ? text.removes(row.anchor.quote) : text.replaces(row.anchor.quote, row.text);
    return { id: row.id, name, ...rowState(row, access, locate) };
  });
}

function rowState(row: SentEdit, access: EditAccess, locate?: (anchor: TextAnchor) => boolean): { state: string; meta?: string } {
  if (row.state === "accepted") return { state: text.applied, meta: text.appliedMeta };
  if (row.state === "rejected") return { state: text.refused };
  if (locate && !locate(row.anchor)) return { state: text.outdated, meta: text.outdatedMeta };
  if (access.kind === "open") return { state: text.waitsToApply };
  if (access.reason === "off" || access.reason === "revoked") return { state: text.waitsForStudent };
  return { state: text.sentOnly };
}

/** The label shown over a segment, or null for the student's own text. */
export function segmentMark(segment: MarkedSegment): string | null {
  return segment.author === "teacher" ? text.mark : null;
}
