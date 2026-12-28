// ED-NAST-PREDAN-OSNOVA: what a teacher keeps about one submitted version: notes beside the text, the chapters read and
// the final letter. The prototype kept these in the browser (predaja/reader.js, save()); here each has its own route.
// The student reads only confirmed notes of a feedback kind and published letters, so nothing is confirmed before "Zaključi pregled".
import { createApi } from "@/client/api";
import type { TextAnchor } from "@/domain/collaboration";

export type NoteType = "personal" | "feedback";
export type Note = { readonly id: string; readonly type: NoteType; readonly shared: boolean; readonly anchor: TextAnchor; readonly text: string; readonly rev: number };
export type Letter = {
  readonly draft: { readonly text: string; readonly rev: number } | null;
  readonly published: { readonly version: number; readonly text: string; readonly publishedAt: string } | null;
};
export type Fault = "signedOut" | "conflict" | "invalid" | "unavailable";
export type Answer<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly fault: Fault };
/** The submitted version these belong to; the letter is published only for the submission the teacher has open. */
export type Subject = { readonly documentId: string; readonly revision: number; readonly submissionId?: string };

type Api = ReturnType<typeof createApi>;
type WireNote = { id: string; kind: "personal" | "must" | "sugg" | "praise"; state: "draft" | "confirmed"; anchor: Omit<TextAnchor, "nodeId"> & { nodeId: string }; text: string; rev: number };

const faultOf = (status: number): Fault => (status === 401 ? "signedOut" : status === 409 ? "conflict" : status === 422 ? "invalid" : "unavailable");
const noteOf = (n: WireNote): Note => ({ id: n.id, type: n.kind === "personal" ? "personal" : "feedback", shared: n.kind !== "personal" && n.state === "confirmed", anchor: { ...n.anchor, nodeId: n.anchor.nodeId as TextAnchor["nodeId"] }, text: n.text, rev: n.rev });

async function answer<B, T>(ask: () => Promise<{ ok: true; body: B } | { ok: false; status: number }>, read: (body: B) => T): Promise<Answer<T>> {
  try {
    const got = await ask();
    return got.ok ? { ok: true, value: read(got.body) } : { ok: false, fault: faultOf(got.status) };
  } catch {
    return { ok: false, fault: "unavailable" };
  }
}

export function reviewData({ documentId, revision, submissionId }: Subject, api: Api = createApi()) {
  const version = { documentId, revision: String(revision) };
  const letterOf = (b: { draft: Letter["draft"]; published: Letter["published"] }): Letter => ({
    draft: b.draft && { text: b.draft.text, rev: b.draft.rev },
    published: b.published && { version: b.published.version, text: b.published.text, publishedAt: b.published.publishedAt },
  });
  // These endpoints bind BOTH draft revision and submission. A missing receipt is never an unscoped write.
  const unbound = (): Promise<Answer<Letter>> => Promise.resolve({ok:false, fault:"conflict"});
  const chapters = (b: { chapters: { nodeId: string }[] }): ReadonlySet<string> => new Set(b.chapters.map((c) => c.nodeId));
  return {
    notes: () => answer(() => api("teacher.text-notes.get", { params: version, query: undefined, body: undefined }), (b) => b.notes.map(noteOf)),
    addNote: (type: NoteType, anchor: TextAnchor, text: string) => answer(() => api("teacher.text-notes.post", {
      params: version, query: undefined, body: { kind: type === "personal" ? "personal" : "sugg", state: "draft", anchor, text },
    }), noteOf),
    /** A changed note is a draft again: the student reads the new text only after the next confirmation. */
    changeNote: (note: Note, change: { readonly type: NoteType; readonly text: string }) => answer(() => api("teacher.text-note.patch", {
      params: { documentId, noteId: note.id }, query: undefined,
      body: { rev: note.rev, state: "draft", text: change.text, ...(change.type === note.type ? {} : { kind: change.type === "personal" ? "personal" as const : "sugg" as const }) },
    }), noteOf),
    shareNote: (note: Note) => answer(() => api("teacher.text-note.patch", {
      params: { documentId, noteId: note.id }, query: undefined, body: { rev: note.rev, state: "confirmed" },
    }), noteOf),
    removeNote: (note: Note) => answer(() => api("teacher.text-note.delete", { params: { documentId, noteId: note.id }, query: undefined, body: undefined }), () => null),
    readChapters: () => answer(() => api("teacher.version-reading-progress.get", { params: version, query: undefined, body: undefined }), chapters),
    markChapters: (ids: Iterable<string>) => answer(() => api("teacher.version-reading-progress.put", { params: version, query: undefined, body: { chapters: [...new Set(ids)] } }), chapters),
    letter: () => answer(() => api("teacher.work-conclusion-draft.get", { params: { documentId }, query: undefined, body: undefined }), letterOf),
    saveLetter: (text: string, rev: number | null) => !submissionId ? unbound() : answer(() => api("teacher.work-conclusion-draft.put", {
      params: { documentId }, query: undefined, body: { text: text.trim() === "" ? null : text.normalize("NFC"), rev, expectedSubmissionId:submissionId },
    }), letterOf),
    publishLetter: (rev: number) => !submissionId ? unbound() : answer(() => api("teacher.work-conclusion-packages.post", { params: { documentId }, query: undefined, body: { rev, expectedSubmissionId:submissionId } }), letterOf),
  };
}
export type ReviewData = ReturnType<typeof reviewData>;

/**
 * "Zaključi pregled": the letter first, then the notes that belong to it. A failed letter shares nothing; notes that
 * could not be shared stay drafts and are returned, so the screen can say so and try them again.
 */
export async function concludeReview(data: Pick<ReviewData, "publishLetter" | "shareNote">, rev: number, notes: readonly Note[]):
  Promise<Answer<{ readonly letter: Letter; readonly notes: readonly Note[]; readonly left: readonly Note[] }>> {
  const letter = await data.publishLetter(rev);
  if (!letter.ok) return letter;
  const left: Note[] = [];
  const after: Note[] = [];
  for (const note of notes) {
    if (note.type === "personal" || note.shared) { after.push(note); continue; }
    const got = await data.shareNote(note);
    after.push(got.ok ? got.value : note);
    if (!got.ok) left.push(note);
  }
  return { ok: true, value: { letter: letter.value, notes: after, left } };
}
