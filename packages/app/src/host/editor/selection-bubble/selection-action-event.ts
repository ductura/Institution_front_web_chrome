// ED-CIJELI: Uredi › Odloži and the palette's "Odloži" and "U fusnotu" run the same action the selection
// bubble and the right-click menu run (selection-actions.ts), through one event, so the stash and the
// footnote keep a single path. The text menu, which holds the actions, takes the event.
export const SELECTION_ACTION_EVENT = "ductura:selection-action";

/** The actions the event may ask for: what the bubble offers and nothing that writes outside the selection. */
export const REQUESTABLE_ACTIONS = ["stash", "toFootnote", "toQuote", "caseUp", "caseLow", "caseFirst", "moveParagraphUp", "moveParagraphDown"] as const;
export type RequestableAction = (typeof REQUESTABLE_ACTIONS)[number];

/** Asks the text's actions to run `id` on the current selection; false when no host took the request. */
export function requestSelectionAction(id: RequestableAction, target: EventTarget = document): boolean {
  return !target.dispatchEvent(new CustomEvent(SELECTION_ACTION_EVENT, { detail: id, cancelable: true }));
}

/** The action an event asks for; anything else (an old or foreign event) asks for nothing. */
export function requestedAction(event: Event): RequestableAction | null {
  const detail = (event as CustomEvent<unknown>).detail;
  return REQUESTABLE_ACTIONS.find((id) => id === detail) ?? null;
}
