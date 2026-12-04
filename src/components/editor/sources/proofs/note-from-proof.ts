/**
 * ED-CIJELI (C-52): the proof viewer asks the source notebook to open its form prefilled from a proof.
 * Client-side only: the note is saved by the notebook's own form through the existing notes route.
 */
export const NOTE_FROM_PROOF_EVENT = "ductura:note-from-proof";

export type NoteFromProof = { readonly sourceId: string; readonly page: string; readonly note: string };

export function requestNoteFromProof(detail: NoteFromProof): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<NoteFromProof>(NOTE_FROM_PROOF_EVENT, { detail }));
}

export function onNoteFromProof(handler: (detail: NoteFromProof) => void): () => void {
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<NoteFromProof>).detail;
    if (detail && typeof detail.sourceId === "string") handler(detail);
  };
  window.addEventListener(NOTE_FROM_PROOF_EVENT, listener);
  return () => window.removeEventListener(NOTE_FROM_PROOF_EVENT, listener);
}
