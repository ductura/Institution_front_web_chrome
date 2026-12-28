import type { LiveSubmission, ShownSubmission, SubmissionTarget } from "./shown-submission";

/** Test stand-in for the submission on screen; by default a work that was not submitted. Invented ids only. */
export const shownFixture = (
  target: SubmissionTarget = { kind: "none" },
  recheck: () => Promise<LiveSubmission> = async () => ("id" in target ? { kind: "submission", id: target.id, revision: 1 } : { kind: "none" }),
): ShownSubmission => ({ target, revision: target.kind === "ready" ? 1 : null, href: "/nastavnik/radovi/d1", recheck });
