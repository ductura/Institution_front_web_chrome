/**
 * The student's own notes about named versions (ED-POB-54).
 *
 * A note is private working material: it is never part of the evidence, a submission or an export.
 * Any answer outside the closed shape is `unavailable`.
 */
import { createApi } from "./api";

export const VERSION_NOTE_LIMIT = 500;

type Failure = "signedOut" | "unavailable";
export type VersionNotesResult = { readonly kind: "ready"; readonly notes: ReadonlyMap<number, string> } | { readonly kind: Failure };
export type VersionNoteResult = { readonly kind: "saved"; readonly note: string | null } | { readonly kind: Failure };

/** The server takes NFC text with line feeds only, without control or direction characters and without outer space. */
export function versionNoteText(value: string): string | null {
  const text = value.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\t/g, " ")
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "").trim();
  return text === "" ? null : text;
}

export async function readVersionNotes(documentId: string, api = createApi()): Promise<VersionNotesResult> {
  const notes = new Map<number, string>();
  let beforeRevision: number | undefined;
  try {
    for (;;) {
      const result = await api("work.version-notes.get", { params: { documentId }, query: beforeRevision === undefined ? {} : { beforeRevision: String(beforeRevision) }, body: undefined });
      if (!result.ok) return { kind: result.status === 401 ? "signedOut" : "unavailable" };
      for (const { revision, note } of result.body.notes) notes.set(revision, note);
      const next = result.body.nextBeforeRevision;
      if (next === null) return { kind: "ready", notes };
      // Each page must go further back, or the reading would not end.
      if (beforeRevision !== undefined && next >= beforeRevision) return { kind: "unavailable" };
      beforeRevision = next;
    }
  } catch {
    return { kind: "unavailable" };
  }
}

/** Null deletes the note. */
export async function putVersionNote(documentId: string, revision: number, note: string | null, api = createApi()): Promise<VersionNoteResult> {
  try {
    const result = await api("work.version-note.put", { params: { documentId, revision: String(revision) }, query: undefined, body: { note } });
    if (!result.ok) return { kind: result.status === 401 ? "signedOut" : "unavailable" };
    return result.body.revision === revision ? { kind: "saved", note: result.body.note } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}
