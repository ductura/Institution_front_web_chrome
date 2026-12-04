// ED-CIJELI owner decision 10: the palette ("Sesija pisanja") asks the footer to open its goal dialog, or, with a
// session running, to end it. The footer owns the state; the palette only sends this request.
export const WRITING_SESSION_EVENT = "ductura:writing-session";

export type WritingSessionRequest = "start" | "end";

export function requestWritingSession(kind: WritingSessionRequest, target: EventTarget = globalThis.window): void {
  target.dispatchEvent(new CustomEvent(WRITING_SESSION_EVENT, { detail: kind }));
}
