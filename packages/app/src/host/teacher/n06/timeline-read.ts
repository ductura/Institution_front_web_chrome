// PRIKAZ-RADA-GRAF: the two extra reads of "Kako je rad nastao": whether the rhythm is on for this work
// (work.input-rhythm-setting.get) and the rhythm itself. When the setting is off or cannot be read, neither pauses nor
// rhythm are shown (owner 5. 12. 2026.).
import { createApi } from "@/client/api";

import { readRhythm } from "../review/rhythm/read";
import type { RhythmBurst } from "../review/rhythm/model";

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
