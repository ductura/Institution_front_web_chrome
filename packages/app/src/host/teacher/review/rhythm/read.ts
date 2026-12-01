// NF5-Q4-RITAM-PREGLED: the one read of the raw rhythm, work.input-rhythm.get from the contract extract, through
// createApi, which also holds the answer to the generated schema. The route is the server's as merged: the same
// answer for the student who owns the work and for its readers (owner_or_course_teacher); this screen asks for no
// wider access. Another's or an unknown work is 404 and reads as `unavailable`, so the screen never says it exists.
import { createApi, type ApiOptions } from "@/client/api";

import type { RhythmRead } from "./model";

const OPERATION = "work.input-rhythm.get";

export type RhythmCall = (documentId: string) => Promise<RhythmRead>;

export function rhythmReader(options?: ApiOptions): RhythmCall {
  return async (documentId) => {
    if (documentId.length === 0) return { kind: "unavailable" };
    try {
      const answer = await createApi(options)(OPERATION, { params: { documentId }, query: undefined, body: undefined });
      if (answer.ok) return { kind: "ready", bursts: answer.body.bursts };
      if (answer.status === 401) return { kind: "signedOut" };
    } catch {
      return { kind: "unavailable" };
    }
    return { kind: "unavailable" };
  };
}

export const readRhythm: RhythmCall = (documentId) => rhythmReader()(documentId);
