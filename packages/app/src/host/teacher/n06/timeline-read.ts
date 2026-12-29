// PRIKAZ-RADA-GRAF: the extra reads of "Kako je rad nastao": whether the rhythm is on for this work
// (work.input-rhythm-setting.get) and the rhythm itself. When the setting is off or cannot be read, neither pauses,
// rhythm nor speed are shown (owner 5. 12. and 24. 12. 2026.). The words per session give the speed.
import { matchesSchema } from "@/client/schema-check";
import type { ProcessSummaryV1 } from "@/client/process-summary";
import { createApi } from "@/client/api";

import { readEnabledRhythm } from "../review/rhythm/read";
import type { RhythmBurst } from "../review/rhythm/model";

/** Whether an earlier version was restored in each session; null when that cannot be known, undefined from a server that does not say. */
export type SessionRestores = readonly boolean[] | null | undefined;
export type TimelineWords = { readonly words: readonly (number | null)[];
  /** The words taken out in each session, as the server counts them (notes and tables included). */
  readonly removed?: readonly (number | null)[];
  readonly insertedAt: readonly string[]; readonly restores?: SessionRestores;
  /** The minutes of the imports and of the transfers from the assistant, each named. */
  readonly keys?: readonly { readonly kind: "import" | "ai-transfer"; readonly at: string }[] };

type Span = { readonly from: string; readonly to: string };
/** One entry per session in the same order: two sessions may share a span, so only the order tells them apart. */
const ofSessions = (given: readonly Span[], items: readonly Span[]) => given.length === items.length && given.every((g, i) => g.from === items[i]!.from && g.to === items[i]!.to);

/**
 * The words added per session (process-summary/details `sessionWords`) in the order of `items`, and the minutes of the
 * imports and transfers. Null when they cannot be read or do not belong to these sessions. VR-2c: the restores
 * (`sessionRestores`) that do not belong to these sessions count as not known, never as none.
 */
export async function readTimelineWords(documentId: string, summary: ProcessSummaryV1): Promise<TimelineWords | null> {
  try {
    const answer = await createApi()("projection.process-summary-details.post", { params: undefined, query: undefined, body: { documentId } });
    if (!answer.ok || answer.body.sessionWords === undefined) return null;
    // A transfer or a gap can change while every session keeps the same boundaries.
    if (!matchesSchema({ const: summary }, answer.body.summary)) return null;
    const items = summary.sessions.items;
    const { sessionWords, keyEvents, sessionRestores } = answer.body;
    if (!ofSessions(sessionWords, items)) return null;
    const restores = sessionRestores === undefined ? undefined : sessionRestores !== null && ofSessions(sessionRestores, items) ? sessionRestores.map((r) => r.restored) : null;
    return { words: sessionWords.map((w) => w.wordsAdded ?? null), removed: sessionWords.map((w) => w.wordsDeleted ?? null), insertedAt: keyEvents.map((e) => e.at.from), restores, keys: keyEvents.map((e) => ({ kind: e.kind, at: e.at.from })) };
  } catch {
    return null;
  }
}

/** The bursts when the rhythm is on for the work, otherwise null. */
export async function readTimelineRhythm(documentId: string): Promise<readonly RhythmBurst[] | null> {
  try {
    const setting = await createApi()("work.input-rhythm-setting.get", { params: { documentId }, query: undefined, body: undefined });
    if (!setting.ok || !setting.body.enabled) return null;
  } catch {
    return null;
  }
  const rhythm = await readEnabledRhythm(documentId);
  return rhythm.kind === "ready" ? rhythm.bursts : null;
}
