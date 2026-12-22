"use client";

import { useMemo } from "react";

import { createSaveMirror } from "./save-state/save-mirror";

/**
 * What the sample's status bar does not carry any more (public/ogledni-rad `bottom()`: words, Lekta, text size, theme, export):
 * the assignment's scope line ("152 / 2000 do 2500 riječi, ...") and the words of the selection. The status bar publishes
 * them here, display only, and "Statistika rada" shows them. Nothing here decides or saves.
 */
const scope = createSaveMirror<{ readonly text: string | null }>();
const selection = createSaveMirror<{ readonly words: number }>();

export function ScopeNoteMirror({ text }: { text: string | null }) {
  scope.usePublish(useMemo(() => ({ text }), [text]));
  return null;
}

/** The scope line the status bar would say, or null when the work has no range. */
export function useScopeNote(): string | null {
  return scope.useValue()?.text ?? null;
}

export function SelectionWordsMirror({ words }: { words: number }) {
  selection.usePublish(useMemo(() => ({ words }), [words]));
  return null;
}

/** Words in the current selection; 0 for a caret. */
export function useSelectionWords(): number {
  return selection.useValue()?.words ?? 0;
}
