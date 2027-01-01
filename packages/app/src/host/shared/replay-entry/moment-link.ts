import { historyReplayLink } from "./entry";

/** The replay at the revision a question was asked about; null when it names none. `atRevision` is not in the
 * generated contract yet (EF-172), so it is read as an unknown field and checked here. */
export function momentRevision(question: object): number | null {
  const revision = "atRevision" in question ? question.atRevision : null;
  return typeof revision === "number" && Number.isSafeInteger(revision) && revision >= 1 ? revision : null;
}

export function momentLink(revision: number | null | undefined, replayHref: string | null | undefined): string | null {
  return typeof revision === "number" && replayHref ? historyReplayLink(replayHref, revision) : null;
}
