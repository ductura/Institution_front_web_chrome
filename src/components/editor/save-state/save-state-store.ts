"use client";

import { useMemo } from "react";

import { createSaveMirror } from "./save-mirror";
import type { SaveDialogLevel } from "./save-state-view";

/**
 * ED-OGL-6 §12: the level the status bar shows, mirrored for the top bar's "Spremanje" dialog. Display only: the status bar
 * publishes the level it already derived (`saveLevelOf`, with the signed receipt rule); nothing here saves, records or decides.
 * `blocked`: another tab holds the document. While nothing is published the top bar offers no dialog.
 */
export type SaveStateShown = { readonly level: SaveDialogLevel | null; readonly blocked: boolean; /** The server's last confirmed minute, if known. */ readonly confirmedAt?: string };

const dialog = createSaveMirror<SaveStateShown>();

/** Rendered by the live status bar: publishes its level while it is shown. */
export function SaveStateMirror({ level, blocked, confirmedAt }: SaveStateShown) {
  dialog.usePublish(useMemo(() => ({ level, blocked, confirmedAt }), [level, blocked, confirmedAt]));
  return null;
}

/** The level the status bar shows now, or null when there is no live status bar. */
export function useSaveStateShown(): SaveStateShown | null {
  return dialog.useValue();
}

/** ED-OGL-6 §12: "Spremanje" leads to the conflict dialog when one is on the page; false when none took the request. */
export const CONFLICT_DIALOG_EVENT = "ductura:conflict-dialog";

export function requestConflictDialog(target: EventTarget = document): boolean {
  return !target.dispatchEvent(new Event(CONFLICT_DIALOG_EVENT, { cancelable: true }));
}
