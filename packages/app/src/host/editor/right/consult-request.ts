// The Mentor tab's two icons (sample: "Konzultacije" in the heading, "Zapisnici konzultacija" in the person row) open the
// consultation windows of the Work tab's ConsultPanel. The panel may mount a moment later (the tab is switched first), so the
// request also waits here, as comment-more.ts does for the Comments card.

export type ConsultPart = "slots" | "records";

export const CONSULT_EVENT = "ductura:consult-open";
/** How long a request waits for a panel that mounts later. */
export const CONSULT_WAIT_MS = 5000;

let waiting: { part: ConsultPart; at: number } | null = null;

export function requestConsult(part: ConsultPart, target: EventTarget = document, now: number = Date.now()): void {
  waiting = { part, at: now };
  target.dispatchEvent(new CustomEvent(CONSULT_EVENT));
}

/** The part a request waits for, once; null when none waits or it waited too long. */
export function takeConsult(now: number = Date.now()): ConsultPart | null {
  const request = waiting;
  waiting = null;
  return request !== null && now - request.at <= CONSULT_WAIT_MS ? request.part : null;
}
