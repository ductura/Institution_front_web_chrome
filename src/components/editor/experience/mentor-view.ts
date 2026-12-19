// ED-MENTOR-POGLED (Daniel 18. 12.): "Mentor" in the top bar is the sample's role switch (ogledni-rad engine.js
// `toggleRole`). The same page and layout stay; the text becomes read-only, the comment marks and the gutter show,
// the right panel turns to the Mentor tab on its open topics and the command list becomes the mentor's (tools.js:12).
// For the student this is a preview only: no mentor comment is written from here. A second click returns to writing.
// It lives for the page only (no storage); the work page resets it when it opens and closes (engine.js:17).

import { useSyncExternalStore } from "react";

type Listener = (on: boolean) => void;

let current = false;
const listeners = new Set<Listener>();

export function mentorView(): boolean {
  return current;
}

export function setMentorView(on: boolean): void {
  if (on === current) return;
  current = on;
  listeners.forEach((listener) => listener(on));
}

export function toggleMentorView(): void {
  setMentorView(!current);
}

/** Calls `listener` on each change; returns the function that stops listening. */
export function watchMentorView(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Whether the mentor's view is on, following each change. */
export function useMentorView(): boolean {
  return useSyncExternalStore(watchMentorView, mentorView, () => false);
}

/** The words of the switch and of the command that leaves it (the sample's role button and its `role` command). */
export const mentorViewHr = {
  button: "Mentor",
  on: "Prikaz mentora: tekst je samo za čitanje. Ponovni klik vraća pisanje.",
  off: "Prikaz mentora",
  back: "Natrag na pisanje",
} as const;
