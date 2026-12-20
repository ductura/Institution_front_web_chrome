// Daniel 18. 12. (the sample's `show()`: every "more" opens one window): the Mentor tab's "⋯" asks the Comments card to
// open its "more" window, which holds the card's own parts (the state of the work, the scope, the filters, "Uz tekst",
// "Riješi redom" and the actions of the old "Više"). The card may mount a moment later, so the request also waits here.

export const COMMENT_MORE_EVENT = "ductura:comment-more";
/** How long a request waits for a card that mounts later. */
export const MORE_WAIT_MS = 5000;

let waiting: number | null = null;

export function requestCommentMore(target: EventTarget = document, now: number = Date.now()): void {
  waiting = now;
  target.dispatchEvent(new CustomEvent(COMMENT_MORE_EVENT));
}

/** True once when a request is still waiting for a card. */
export function takeCommentMore(now: number = Date.now()): boolean {
  const at = waiting;
  waiting = null;
  return at !== null && now - at <= MORE_WAIT_MS;
}
