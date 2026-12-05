/**
 * ED-CIJELI (C-52): the proof viewer asks the source notebook to open its form prefilled from a proof.
 * Client-side only: the note is saved by the notebook's own form through the existing notes route.
 */
import { requestRevealSection } from "../../layout-prefs/reveal-section";

export const NOTE_FROM_PROOF_EVENT = "ductura:note-from-proof";

export type NoteFromProof = { readonly sourceId: string; readonly page: string; readonly note: string; readonly quote?: string };

/** How long a request waits for the notebook to appear (the "Odloženo" section may be hidden in the panel preferences). */
const PENDING_MS = 5000;
let pending: { detail: NoteFromProof; at: number } | null = null;

/**
 * Asks the notebook to open its form. When nobody listens (the section is hidden, so the notebook is not mounted), the
 * request is kept for a moment and the panel is asked to show the section; the notebook takes it as it appears.
 */
export function requestNoteFromProof(detail: NoteFromProof): void {
  if (typeof window === "undefined") return;
  const handled = !window.dispatchEvent(new CustomEvent<NoteFromProof>(NOTE_FROM_PROOF_EVENT, { detail, cancelable: true }));
  if (handled) return;
  pending = { detail, at: Date.now() };
  requestRevealSection("stash");
}

export function onNoteFromProof(handler: (detail: NoteFromProof) => void): () => void {
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<NoteFromProof>).detail;
    if (detail && typeof detail.sourceId === "string") { event.preventDefault(); pending = null; handler(detail); }
  };
  window.addEventListener(NOTE_FROM_PROOF_EVENT, listener);
  if (pending) {
    const waiting = pending;
    pending = null;
    if (Date.now() - waiting.at <= PENDING_MS) handler(waiting.detail);
  }
  return () => window.removeEventListener(NOTE_FROM_PROOF_EVENT, listener);
}
