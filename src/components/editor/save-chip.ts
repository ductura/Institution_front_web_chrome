"use client";

import { useMemo } from "react";
import { createSaveMirror } from "./save-state/save-mirror";

/**
 * ED-DIZ (gornja traka): the status bar's save chip, mirrored for the top bar's dot beside the title. Display only: the
 * status bar publishes what it already shows, the top bar reads it; nothing here saves, records or decides a level.
 */
export type SaveChip = { readonly text: string; readonly dot: string };

const chip = createSaveMirror<SaveChip>();

/** Rendered inside the status bar's chip: publishes it while it is shown. */
export function SaveChipMirror({ text, dot }: SaveChip) {
  chip.usePublish(useMemo(() => ({ text, dot }), [text, dot]));
  return null;
}

/** The chip the status bar shows now, or null when there is no status bar. */
export function useSaveChip(): SaveChip | null {
  return chip.useValue();
}
