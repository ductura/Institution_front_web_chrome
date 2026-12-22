"use client";

import { createContext, useContext } from "react";

/**
 * Where the student's own "Reprodukcija" of the open work is, and whether it is offered at all (a draft of a text work
 * that is not an offline copy). The sample's top bar has no such link, so the host publishes the target here and the tool
 * row's "Svi alati i naredbe" lists it. Null: nothing to offer (spreadsheet, slides, a submitted work, an offline copy).
 */
export const StudentReplayHref = createContext<string | null>(null);

/** The replay page of the open work, or null where the host does not offer it. */
export function studentReplayHrefOf(
  here: string,
  open: { readonly draft: boolean; readonly text: boolean; readonly spreadsheet: boolean; readonly offlineCopy: boolean },
): string | null {
  return open.draft && open.text && !open.spreadsheet && !open.offlineCopy ? `${here}/reprodukcija` : null;
}

/** The target for the command that opens the replay in a new tab; null when it is not offered. */
export function useStudentReplayHref(): string | null {
  return useContext(StudentReplayHref);
}
