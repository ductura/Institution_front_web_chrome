// ED-CIJELI (toolbar2.js CMD nextComment / prevComment): the palette asks the Comments card to step to the
// next or previous comment. The card may not be mounted yet (its group opens first), so the request also
// waits here, briefly, for the card that mounts next.

export const COMMENT_STEP_EVENT = "ductura:comment-step";
/** How long a request waits for a card that mounts later; past it, an old request steps nothing. */
export const STEP_WAIT_MS = 5000;

let waiting: { by: 1 | -1; at: number } | null = null;

export function requestCommentStep(by: 1 | -1, target: EventTarget = document, now: number = Date.now()): void {
  waiting = { by, at: now };
  target.dispatchEvent(new CustomEvent(COMMENT_STEP_EVENT, { detail: by }));
}

/** The request still waiting for a card, taken once. */
export function takeCommentStep(now: number = Date.now()): 1 | -1 | null {
  const request = waiting;
  waiting = null;
  return request !== null && now - request.at <= STEP_WAIT_MS ? request.by : null;
}

/** The direction an event carries, or null when it is not a valid step. */
export function stepOf(event: Event): 1 | -1 | null {
  const detail = (event as CustomEvent<unknown>).detail;
  return detail === 1 || detail === -1 ? detail : null;
}
