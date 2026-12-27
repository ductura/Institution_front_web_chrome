// ED-CIJELI: Uredi › Odloži and the palette's "Odloži" and "U fusnotu" run the same action the selection
// bubble and the right-click menu run (selection-actions.ts), through one event, so the stash and the
// footnote keep a single path. The text menu, which holds the actions, takes the event.
export const SELECTION_ACTION_EVENT = "ductura:selection-action";

/** The actions the event may ask for: what the bubble offers and nothing that writes outside the selection. */
export const REQUESTABLE_ACTIONS = ["stash", "cut", "toFootnote", "toQuote", "caseUp", "caseLow", "caseFirst", "moveParagraphUp", "moveParagraphDown",
  "duplicateBlock", "removeBlock", "convert", "toTable", "findSource", "tableToText"] as const;
/** ED-POB-81: what is done with the whole block or blocks the selection touches. */
export const BLOCK_ACTIONS = ["moveParagraphUp", "moveParagraphDown", "duplicateBlock", "removeBlock"] as const satisfies readonly (typeof REQUESTABLE_ACTIONS)[number][];
export const isBlockAction = (id: string): id is (typeof BLOCK_ACTIONS)[number] => (BLOCK_ACTIONS as readonly string[]).includes(id);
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
