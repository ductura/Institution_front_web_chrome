import { browserTransport, createApi, type ApiOptions, type ApiResult } from "./api";

type Success = Extract<ApiResult<"work.source-notes.get">, { ok: true }>;
export type SourceNote = Success["body"]["notes"][number];
export type SourceNotesRead =
  | { kind: "ready"; notes: readonly SourceNote[] }
  | { kind: "signedOut" }
  | { kind: "unavailable"; notFound?: true };

export async function readSourceNotes(
  documentId: string, sourceId: string, signal?: AbortSignal, options: ApiOptions = {},
): Promise<SourceNotesRead> {
  try {
    const transport = options.fetchImpl ?? browserTransport;
    const api = createApi({
      ...options,
      fetchImpl: (url, init) => transport(url, { ...init, signal, cache: "no-store" }),
    });
    const result = await api("work.source-notes.get", {
      params: { id: documentId, sourceId }, body: undefined, query: undefined,
    });
    if (result.ok) return { kind: "ready", notes: result.body.notes };
    if (result.status === 401) return { kind: "signedOut" };
    if (result.status === 404 && result.code === "not_found") return { kind: "unavailable", notFound: true };
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}

const fresh = () => createApi({ fetchImpl: (url, init) => browserTransport(url, { ...init, cache: "no-store" }) });

/** A personal register cannot rule out attachments owned by another member of a team. */
export async function assignmentWithoutTeams(assignmentId: string): Promise<boolean> {
  const result = await fresh()("student.work-team.get", { params: { assignmentId }, query: undefined, body: undefined });
  return result.ok && result.body.state === "disabled";
}

/** Only this list includes every row: every type of source, incomplete entries and recommendations. */
export async function absentFromSourceRegister(assignmentId: string, kept: string, dropped: string): Promise<boolean> {
  const list = await fresh()("student.work-source-entries.get", { params: { assignmentId }, query: undefined, body: undefined });
  if (!list.ok) return false;
  const ids = new Set(list.body.sources.map(row => row.id));
  return ids.size === list.body.sources.length && !ids.has(kept) && !ids.has(dropped) &&
    list.body.sources.every(row => row.id === row.record.id);
}

/** What the student may write in a note; at least one field is text (the contract's shapes bound each). */
export type SourceNoteDraft = { quote?: string | null; page?: string | null; note?: string | null };
export type SourceNoteWrite =
  | { kind: "ok"; note: SourceNote }
  | { kind: "signedOut" | "invalid" | "notFound" | "unavailable" };
export type SourceNoteDelete = { kind: "ok" | "signedOut" | "invalid" | "notFound" | "unavailable" };

// Blank text is stored as no text: the contract refuses a string of only whitespace.
const clean = (value: string | null | undefined) => (value == null || value.trim() === "" ? null : value);
const isEmpty = (draft: SourceNoteDraft) => !clean(draft.quote) && !clean(draft.page) && !clean(draft.note);

function failure(result: { ok: false; status: number }): Exclude<SourceNoteWrite, { kind: "ok" }> {
  if (result.status === 401) return { kind: "signedOut" };
  if (result.status === 404) return { kind: "notFound" };
  // 0 is a draft the shared client refused before sending; 400/422 are the server's refusal.
  if (result.status === 0 || result.status === 400 || result.status === 422) return { kind: "invalid" };
  return { kind: "unavailable" };
}

export async function createSourceNote(
  documentId: string, sourceId: string, draft: SourceNoteDraft, options: ApiOptions = {},
): Promise<SourceNoteWrite> {
  if (isEmpty(draft)) return { kind: "invalid" };
  try {
    const result = await createApi(options)("work.source-notes.post", {
      params: { id: documentId, sourceId }, query: undefined,
      body: { quote: clean(draft.quote), page: clean(draft.page), note: clean(draft.note) },
    });
    return result.ok ? { kind: "ok", note: result.body } : failure(result);
  } catch {
    return { kind: "unavailable" };
  }
}

/** PATCH sends the three fields as they now stand, so a cleared field is stored as empty. */
export async function updateSourceNote(
  documentId: string, sourceId: string, noteId: string, draft: SourceNoteDraft, options: ApiOptions = {},
): Promise<SourceNoteWrite> {
  if (isEmpty(draft)) return { kind: "invalid" };
  try {
    const result = await createApi(options)("work.source-notes.patch", {
      params: { id: documentId, sourceId }, query: undefined,
      body: { noteId, quote: clean(draft.quote), page: clean(draft.page), note: clean(draft.note) },
    });
    return result.ok ? { kind: "ok", note: result.body } : failure(result);
  } catch {
    return { kind: "unavailable" };
  }
}

export async function deleteSourceNote(
  documentId: string, sourceId: string, noteId: string, options: ApiOptions = {},
): Promise<SourceNoteDelete> {
  try {
    const result = await createApi(options)("work.source-notes.delete", {
      params: { id: documentId, sourceId }, query: { noteId }, body: undefined,
    });
    return result.ok ? { kind: "ok" } : failure(result);
  } catch {
    return { kind: "unavailable" };
  }
}
