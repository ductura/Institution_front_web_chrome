// PRIKAZ-RADA-GRAF: the extra reads of "Kako je rad nastao": whether the rhythm is on for this work
// (work.input-rhythm-setting.get) and the rhythm itself. When the setting is off or cannot be read, neither pauses,
// rhythm nor speed are shown (owner 5. 12. and 24. 12. 2026.). The words per session give the speed.
import { createApi } from "@/client/api";

import { readRhythm } from "../review/rhythm/read";
import type { RhythmBurst } from "../review/rhythm/model";

export type TimelineWords = { readonly words: readonly (number | null)[]; readonly insertedAt: readonly string[] };

/**
 * The words added per session (process-summary/details `sessionWords`) in the order of `items`, and the minutes of the
 * imports and transfers. Null when they cannot be read or do not belong to these sessions.
 */
export async function readTimelineWords(documentId: string, items: readonly { readonly from: string; readonly to: string }[]): Promise<TimelineWords | null> {
  try {
    const answer = await createApi()("projection.process-summary-details.post", { params: undefined, query: undefined, body: { documentId } });
    if (!answer.ok || answer.body.sessionWords === undefined) return null;
    const { sessionWords, keyEvents } = answer.body;
    if (sessionWords.length !== items.length || sessionWords.some((w, i) => w.from !== items[i]!.from || w.to !== items[i]!.to)) return null;
    return { words: sessionWords.map((w) => w.wordsAdded ?? null), insertedAt: keyEvents.map((e) => e.at.from) };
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
  const rhythm = await readRhythm(documentId);
  return rhythm.kind === "ready" ? rhythm.bursts : null;
}
