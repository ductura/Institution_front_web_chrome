/**
 * ED-CIJELI D08 (mentor3.js card actions): the Mentor card's action buttons ask the parts that own the
 * operation, so no dialog is built twice. "send" opens the existing "Pošalji doradu" dialog of the round's
 * actions, "rehearsal" opens "Proba predaje". "Riješi redom" only needs the comments group in front
 * (requestPanel("comments")). ED-CIJELI D78 (owner decision 13, app.js aiText): "declaration" opens the
 * "Izjava o AI-ju" dialog of the editor (palette and Predaja call requestRevisionAction("declaration")). Whoever owns the operation listens on `window`.
 */
export const REVISION_ACTION_EVENT = "ductura:revision-action";

export type RevisionActionKind = "send" | "rehearsal" | "declaration";

// Not a bare `window` value: no-direct-api.test.ts reads that as a global alias.
export function requestRevisionAction(kind: RevisionActionKind, target: EventTarget = globalThis.window): void {
  target.dispatchEvent(new CustomEvent(REVISION_ACTION_EVENT, { detail: kind }));
}

/** The action an event asks for; any other event asks for nothing. */
export function requestedRevisionAction(event: Event, ...kinds: RevisionActionKind[]): RevisionActionKind | null {
  const detail = (event as CustomEvent<unknown>).detail;
  return kinds.find((k) => k === detail) ?? null;
}
