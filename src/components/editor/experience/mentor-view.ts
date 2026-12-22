// The draft Mentor action opens comments. Only a mounted receipt snapshot offers
// preview mode. A different receipt or leaving that page ends the preview.
import { useEffect, useSyncExternalStore } from "react";

import { requestPanel } from "../layout-prefs/open-panel";

type Listener = (on: boolean) => void;

let owner: symbol | null = null;
let current = false;
const listeners = new Set<Listener>();

const offers = new Set<() => void>();

function watchOffers(listener: () => void): () => void {
  offers.add(listener);
  return () => { offers.delete(listener); };
}

function changeOwner(next: symbol | null) {
  owner = next;
  setMentorView(false);
  offers.forEach((listener) => listener());
}

/** Called only by SubmittedWorkWorkspace with the server receipt. */
export function useSubmittedMentorPreview(documentId: string | undefined, revision: number | undefined): void {
  useEffect(() => {
    if (!documentId?.trim() || revision === undefined || !Number.isSafeInteger(revision) || revision < 0) return;
    const token = Symbol();
    changeOwner(token);
    return () => {
      if (owner !== token) return;
      changeOwner(null);
    };
  }, [documentId, revision]);
}

export function useMentorPreviewAvailable(): boolean {
  return useSyncExternalStore(watchOffers, () => owner !== null, () => false);
}

export function mentorView(): boolean {
  return current;
}

export function setMentorView(on: boolean): void {
  if (on && owner === null) return;
  if (on !== current) {
    current = on;
    listeners.forEach((listener) => listener(current));
  }
  if (on) requestPanel("comments");
}

export function toggleMentorView(): void {
  setMentorView(!current);
}

/** Calls `listener` on each change; returns the function that stops listening. */
export function watchMentorView(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useMentorView(): boolean {
  return useSyncExternalStore(watchMentorView, mentorView, () => false);
}

export const mentorViewHr = {
  button: "Mentor",
  comments: "Komentari mentora",
  on: "Prikaz mentora. Ponovni klik vraća pregled predanog rada.",
  off: "Prikaz mentora",
  back: "Natrag na predani rad",
} as const;
