// R-4. Ordinary explanations of a live work are visible to its owner and readers,
// even before submission. Neither a private paste-sign nor a submission annotation.
import { createApi } from "./api";
import type { ReplayStepReference } from "./replay-record/replay-player";
import { noteText, type NoteSendOutcome } from "./session-notes";

// R-126. Stable, human-readable values in the export. Never inferred from the diff.
export const REVISION_TYPES = ["Sitna dorada", "Preformulacija", "Promjena smisla dijela rada", "Promjena smisla cijelog rada"] as const;
export const NO_REVISION_TYPE = "Bez oznake";
export type StepField = "step-note" | "revision-type";
export const isRevisionType = (text: string | null) => text === NO_REVISION_TYPE || REVISION_TYPES.some(type => type === text);

const contexts = ["own_notes", "dictated", "own_earlier_text", "moved_within_work", "other"] as const;
export type StepNote = {
  readonly id: string;
  readonly eventId: string;
  readonly context: typeof contexts[number];
  readonly text: string | null;
  readonly supersedes: string | null;
  readonly at: string;
};
export type StepNoteInput = {
  readonly eventId: string;
  readonly context: "other";
  readonly text: string;
  readonly supersedes: string | null;
};
type Trail = { readonly head: StepNote; readonly earlier: readonly StepNote[] };
type Outcome = { readonly kind: "ok"; readonly rows: readonly StepNote[] }
  | { readonly kind: "signedOut" | "forbidden" | "unavailable" };
export interface StepNotesPort {
  list(documentId: string, include?: "withRevisionTypes"): Promise<Outcome>;
  send(documentId: string, input: StepNoteInput): Promise<NoteSendOutcome>;
}

const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
function keyOf({ segmentHash, sequence, step }: ReplayStepReference, field: StepField): string | null {
  if (typeof segmentHash !== "string" || !/^[a-f0-9]{64}$/.test(segmentHash) || !positive(sequence) || !positive(step)) return null;
  return `${field}/${segmentHash}/${sequence}/${step}`;
}

function stepKey(key: string) {
  if (typeof key !== "string") return false;
  const match = /^(?:step-note|revision-type)\/([a-f0-9]{64})\/([1-9]\d{0,15})\/([1-9]\d{0,15})$/.exec(key);
  return match !== null && positive(Number(match[2])) && positive(Number(match[3]));
}

const forbidden = /[\uD800-\uDFFF\uFEFF\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069\u0000-\u0009\u000B-\u001F\u007F-\u009F]/u;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const validText = (text: string) => typeof text === "string" && !forbidden.test(text) && noteText(text) === text;

// Follow only supersedes, even if timestamps tie. Every row must belong to one
// unbroken chain, never borrowing a predecessor from another event.
function chain(rows: readonly StepNote[]): Trail | null {
  const byId = new Map(rows.map(row => [row.id, row]));
  const replaced = new Set(rows.map(row => row.supersedes));
  const head = rows.find(row => !replaced.has(row.id));
  if (!head || byId.size !== rows.length) return null;
  const earlier: StepNote[] = [];
  let current = head;
  while (current.supersedes !== null) {
    byId.delete(current.id);
    const previous = byId.get(current.supersedes);
    if (!previous) return null;
    earlier.push(previous);
    current = previous;
  }
  return byId.size === 1 ? { head, earlier } : null;
}

export function stepTrail(rows: readonly StepNote[], reference: ReplayStepReference, field: StepField = "step-note"): Trail | null {
  const eventId = keyOf(reference, field);
  return eventId === null ? null : chain(rows.filter(row => row.eventId === eventId));
}

/** Build only a presence index over the confirmed reply. Reuse the same chain
 * checks as stepTrail without scanning the entire reply for every change. */
export function explainedSteps(rows: readonly StepNote[]) {
  const groups = new Map<string, StepNote[]>();
  for (const row of rows) {
    if (!row.eventId.startsWith("step-note/")) continue;
    const group = groups.get(row.eventId);
    if (group) group.push(row);
    else groups.set(row.eventId, [row]);
  }
  const confirmed = new Set<string>();
  for (const [key, items] of groups) {
    const head = chain(items)?.head;
    if (head && (head.context !== "other" || head.text?.trim())) confirmed.add(key);
  }
  return (reference: ReplayStepReference) => {
    const key = keyOf(reference, "step-note");
    return key !== null && confirmed.has(key);
  };
}

function validInput(body: StepNoteInput) {
  return stepKey(body.eventId) && body.context === "other" && validText(body.text)
    && (!body.eventId.startsWith("revision-type/") || (isRevisionType(body.text)
      && (body.text !== NO_REVISION_TYPE || body.supersedes !== null)))
    && (body.supersedes === null || (typeof body.supersedes === "string" && uuid.test(body.supersedes)))
    && new TextEncoder().encode(JSON.stringify(body)).length <= 4096;
}

export function stepInput(rows: readonly StepNote[], reference: ReplayStepReference, typed: string, field: StepField = "step-note"): StepNoteInput | null {
  const eventId = keyOf(reference, field);
  const text = noteText(typed);
  if (!eventId || !text || forbidden.test(typed.replace(/\r\n?/g, "\n"))) return null;
  const trail = stepTrail(rows, reference, field);
  if (!trail && rows.some(row => row.eventId === eventId)) return null;
  const input: StepNoteInput = { eventId, context: "other", text, supersedes: trail?.head.id ?? null };
  return validInput(input) ? input : null;
}

const failure = (status: number) => status === 401 ? "signedOut" : status === 403 || status === 404 ? "forbidden" : "unavailable";

export function createStepNotes(call: ReturnType<typeof createApi>): StepNotesPort {
  return {
    async list(documentId, include) {
      try {
        const result = await call("work.event-explanations.get", { params: { documentId }, query: undefined, body: undefined });
        if (!result.ok) return { kind: failure(result.status) };
        const rows: StepNote[] = [];
        const groups = new Map<string, StepNote[]>();
        const ids = new Set<string>();
        for (const { explanationId: id, eventId, context, text, supersedes, createdAt: at } of result.body.explanations) {
          if (ids.has(id)) return { kind: "unavailable" };
          ids.add(id);
          if (!stepKey(eventId) || (!include && eventId.startsWith("revision-type/"))) continue;
          if (!contexts.includes(context) || (text === null ? context === "other" : !validText(text))
            || new Date(at).toISOString() !== at) return { kind: "unavailable" };
          const row = { id, eventId, context, text, supersedes, at };
          rows.push(row);
          const group = groups.get(eventId);
          if (group) group.push(row);
          else groups.set(eventId, [row]);
        }
        for (const group of groups.values()) if (!chain(group)) return { kind: "unavailable" };
        return { kind: "ok", rows };
      } catch {
        return { kind: "unavailable" };
      }
    },
    async send(documentId, { eventId, context, text, supersedes }) {
      const body = { eventId, context, text, supersedes };
      if (!validInput(body)) return { kind: "invalid" };
      try {
        const result = await call("work.event-explanations.post", { params: { documentId }, query: undefined, body });
        if (result.ok) return { kind: "ok" };
        if (result.status === 409) return { kind: "changed" };
        if (result.status === 422 || result.code === "client_rejected") return { kind: "invalid" };
        return { kind: failure(result.status) };
      } catch {
        return { kind: "unavailable" };
      }
    },
  };
}

export const stepNotes: StepNotesPort = {
  list: (documentId, include) => createStepNotes(createApi()).list(documentId, include),
  send: (documentId, input) => createStepNotes(createApi()).send(documentId, input),
};
