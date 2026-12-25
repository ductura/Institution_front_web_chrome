// The trail of explanations and one send. Pure but for the port.
import {
  EXPLANATION_CONTEXTS, MAX_EXPLANATION_LENGTH, type EventExplanation, type EventExplanationsPort, type ExplanationContext,
} from "../../../../../../src/client/event-explanations";

export type Draft = { readonly context: ExplanationContext | null; readonly text: string };
/** The newest explanation of one event, and the ones it replaced, newest first. */
export type Trail = { readonly now: EventExplanation; readonly earlier: readonly EventExplanation[] };

/** A note beside the sign of a pasted part belongs to that sign and is shown there. */
export const belongsToSign = (eventId: string): boolean => eventId.startsWith("paste-sign/");

/** By event. The newest is the one no other names; the server lets only one such stand. */
export function trailsOf(rows: readonly EventExplanation[]): ReadonlyMap<string, Trail> {
  const byEvent = new Map<string, EventExplanation[]>();
  for (const row of rows) if (!belongsToSign(row.eventId)) byEvent.set(row.eventId, [...(byEvent.get(row.eventId) ?? []), row]);
  return new Map([...byEvent].map(([eventId, own]) => {
    const replaced = new Set(own.map((r) => r.supersedes));
    const now = own.findLast((r) => !replaced.has(r.id)) ?? own.at(-1)!;
    return [eventId, { now, earlier: own.filter((r) => r !== now).reverse() }];
  }));
}

/** The text as the server takes it: composed, one kind of line end, no blank edges; null when nothing was typed. */
export const cleanText = (text: string): string | null => text.replace(/\r\n?/g, "\n").replace(/\t/g, " ").normalize("NFC").trim() || null;
export const lengthOf = (text: string): number => [...(cleanText(text) ?? "")].length;

export type DraftProblem = "choose" | "needsText" | "tooLong" | "characters" | "same";
const REFUSED = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\uFEFF\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]|\p{Cs}/u;
export function problemOf(draft: Draft, now: EventExplanation | null): DraftProblem | null {
  const text = cleanText(draft.text);
  if (draft.context === null) return "choose";
  if (draft.context === "other" && text === null) return "needsText";
  if (text !== null && lengthOf(text) > MAX_EXPLANATION_LENGTH) return "tooLong";
  if (text !== null && REFUSED.test(text)) return "characters";
  return now !== null && says(now, draft) ? "same" : null;
}
const says = (row: EventExplanation, draft: Draft): boolean => row.context === draft.context && row.text === cleanText(draft.text);

/** `rows`: what the server holds now, when it was read again. */
export type SendResult = { readonly kind: "saved" | "moved" | "unknown"; readonly rows?: readonly EventExplanation[]; readonly added?: EventExplanation } | { readonly kind: "signedOut" | "forbidden" | "invalid" };

/**
 * Adds the explanation after `now`. Where the answer was lost or the event has a newer one, the trail is read again: if its newest says
 * the same, this very explanation is there and nothing is written twice; otherwise the student decides on what they now see.
 */
export async function sendExplanation(port: EventExplanationsPort, documentId: string, eventId: string, draft: Draft & { readonly context: ExplanationContext }, now: EventExplanation | null): Promise<SendResult> {
  const sent = await port.send(documentId, { eventId, context: draft.context, text: cleanText(draft.text), supersedes: now?.id ?? null });
  if (sent.kind === "ok") return { kind: "saved", added: sent.row };
  if (sent.kind !== "moved" && sent.kind !== "unknown") return { kind: sent.kind };
  const list = await port.list(documentId);
  if (list.kind !== "ok") return { kind: "unknown" };
  const newest = trailsOf(list.rows).get(eventId)?.now ?? null;
  if (newest !== null && newest.id !== now?.id) return { kind: says(newest, draft) ? "saved" : "moved", rows: list.rows };
  return { kind: "unknown", rows: list.rows };
}

/** Where a text came from can be chosen for a text; a gap and a text of the assistant are only described. */
export const contextsOf = (eventId: string): readonly ExplanationContext[] => (/^(?:gap|ai-transfer)\//.test(eventId) ? ["other"] : EXPLANATION_CONTEXTS);
