import type { ServerState } from "./model";

type Reader = {
  readable?: boolean;
  emptyDraft?: boolean;
  studioEdition?: "live" | number | null;
  shownSubmission?: { revision: number };
};

/** The live reader and the work status arrive independently, including after a return.
 * Only the submitted reader supplies shownSubmission for the bytes on screen. */
export function workView(state: ServerState, receiptVersion: number | undefined, liveSubmitted: boolean,
  { readable, emptyDraft, studioEdition, shownSubmission }: Reader): "draft" | "submission" | "pending" {
  if (state === "nije_predano" && !liveSubmitted && studioEdition === "live" && !shownSubmission && (readable || emptyDraft))
    return "draft";
  // Historical submissions retain their own tools and mismatch notice. StudioFrame
  // enables the current submission overview only for an exact receipt match.
  if ((state === "predano" || state === "nakon_roka") && liveSubmitted && readable && !emptyDraft && receiptVersion !== undefined &&
    typeof studioEdition === "number" && shownSubmission?.revision === studioEdition)
    return "submission";
  return "pending";
}
