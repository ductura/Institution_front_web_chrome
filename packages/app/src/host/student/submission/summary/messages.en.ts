// IDN-16: English of the process summary, step by step. Here: the note form and the track "How the work came about".
// The Croatian in messages.hr.ts is the source; `{n}` and the other holes are filled the same way.
import type { summaryText, trackText } from "./messages.hr";

type Table<T> = { readonly [K in keyof T]: T[K] extends (...args: infer A) => string ? (...args: A) => string : string };

export const notesTextEn: Table<typeof summaryText.notes> = {
  title: "Student's notes",
  none: "No notes.",
  selfReport: (revision: number): string => `omitted source reported after submission, submitted version ${revision}`,
  unavailable: "The notes cannot be loaded at the moment.",
  open: "Add a note (optional)",
  label: "Note on the work (optional)",
  hint: "Before the final submission you can add a note to the work. Notes can only be added.",
  add: "Add note",
  sending: "Adding…",
  cancel: "Cancel",
  added: "The note has been added.",
  seenBy: "The teacher sees it with the summary.",
  offline: "No network. You can add the note when the network is back.",
  toastLabel: "Notifications",
  toastClose: "Close",
};

export const trackTextEn: Table<typeof trackText> = {
  title: "How the work came about",
  label: "Sessions on a timeline",
  session: "Session {n}: {span}, {duration}",
  hint: "Choose a session to see its time and length.",
  legendSession: "Session",
  legendPaste: "Paste above the threshold",
  legendGap: "Gap in the record",
  folded: "The time between sessions is collapsed; the length of a bar follows the length of the session.",
  replay: "Open the replay and all details",
};

export const trackWordsEn = {
  observed: "observed",
  declared: "declared",
  span: "{from} to {to}",
  when: "{day}, segment around {clock}",
} as const;
