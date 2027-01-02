"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { createApi } from "@/client/api";

import { readFrame } from "../n06/read";
import { readTargets } from "../submissions/skupno/targets";

/** The submission the server holds right now. `unknown` is never read as "not submitted". */
export type LiveSubmission =
  | { readonly kind: "submission"; readonly id: string; readonly revision: number }
  | { readonly kind: "none" }
  | { readonly kind: "unknown" };

/** The live submission against the revision on screen. `unshown`: submitted, but that revision is not confirmed (or no text is on screen). */
export type SubmissionTarget =
  | { readonly kind: "none" | "checking" | "unknown" | "unshown" }
  /** `ready`: the live submission is on screen. `other`: another revision is. */
  | { readonly kind: "ready" | "other"; readonly id: string };

export interface ShownSubmission {
  readonly target: SubmissionTarget;
  /** The submitted version on screen; null while it is not confirmed or the text is still being written. */
  readonly revision: number | null;
  /** The work page, which opens on the newest submission. */
  readonly href: string;
  /** Asks the server again; the answer also becomes the target. */
  readonly recheck: () => Promise<LiveSubmission>;
}

/** What a form was filled in for: a submission, or null for a work that was not submitted. Set at the first input. */
export type Bound = string | null;
export type Verdict = "ok" | "checking" | "unknown" | "unshown" | "other" | "new" | "withdrawn";
export type Refusal = Exclude<Verdict, "ok">;

export type LiveRead = (documentId: string) => Promise<LiveSubmission>;

/**
 * Only `nije_predano` is a work without a submission. While a submission waits for its receipt (`ceka`), or the
 * receipt names none, its id and revision come from the assignment; no answer there is `unknown`.
 */
export async function readLiveSubmission(documentId: string): Promise<LiveSubmission> {
  const frame = await readFrame(documentId, undefined, false);
  if (frame.kind !== "ready") return { kind: "unknown" };
  const { state, receipt, assignmentId } = frame.facts;
  if (state === "nije_predano") return { kind: "none" };
  if (receipt?.submissionId) return { kind: "submission", id: receipt.submissionId, revision: receipt.version };
  const row = (await readTargets(createApi(), assignmentId, [documentId], () => true, () => {}))?.get(documentId);
  return row?.submissionId && row.revision !== null ? { kind: "submission", id: row.submissionId, revision: row.revision } : { kind: "unknown" };
}

export function targetOf(live: LiveSubmission | null, revision: number | null): SubmissionTarget {
  if (live === null) return { kind: "checking" };
  if (live.kind !== "submission") return { kind: live.kind };
  if (revision === null) return { kind: "unshown" };
  return { kind: live.revision === revision ? "ready" : "other", id: live.id };
}

/** The submission a new input is for; undefined while the one on screen is not confirmed. */
export function boundOf(target: SubmissionTarget): Bound | undefined {
  return target.kind === "ready" ? target.id : target.kind === "none" ? null : undefined;
}

export function judge(bound: Bound | undefined, target: SubmissionTarget): Verdict {
  switch (target.kind) {
    case "checking": case "unknown": case "unshown": return target.kind;
    case "none": return typeof bound === "string" ? "withdrawn" : "ok";
    default:
      if (bound !== undefined && bound !== target.id) return "new";
      return target.kind === "ready" ? "ok" : "other";
  }
}

/**
 * Sends one teacher action for the submission it was filled in for, never for a newer one and never twice.
 * An unsubmitted work has no id the server could compare, so the state is read again right before the send.
 * A 409 has other causes too: a fresh read tells whether a new submission is one of them.
 */
export async function sendForSubmission<R extends { readonly kind: string }>(
  bound: Bound, recheck: () => Promise<LiveSubmission>, send: (expectedSubmissionId: string | undefined) => Promise<R>,
): Promise<{ readonly refused: Refusal } | { readonly result: R }> {
  const changed = async (): Promise<Refusal | null> => {
    const live = await recheck();
    if (live.kind === "unknown") return "unknown";
    if (live.kind === "none") return bound === null ? null : "withdrawn";
    return live.id === bound ? null : "new";
  };
  if (bound === null) {
    const refused = await changed();
    if (refused !== null) return { refused };
  }
  const result = await send(bound ?? undefined);
  if (result.kind === "conflict") {
    const refused = await changed();
    if (refused !== null) return { refused };
  }
  return { result };
}

/**
 * Which submission is on screen (ARH-C2). `revision` is the shown one, null while it is not confirmed;
 * a new `snapshot` (the text on screen changed) reads the live submission again.
 */
export function useShownSubmission(
  documentId: string, { revision, snapshot, href, enabled = true }: { revision: number | null; snapshot: string; href: string; enabled?: boolean },
  read: LiveRead = readLiveSubmission,
): ShownSubmission {
  const key = `${documentId}|${snapshot}`;
  const [answer, setAnswer] = useState<{ key: string; live: LiveSubmission } | null>(null);
  const latest = useRef({ key, read });
  latest.current = { key, read };
  const order = useRef(0);
  useEffect(() => () => { order.current += 1; }, []);

  const recheck = useCallback(async (): Promise<LiveSubmission> => {
    const mine = ++order.current;
    const requestKey = latest.current.key;
    const live = await latest.current.read(documentId).catch((): LiveSubmission => ({ kind: "unknown" }));
    // A later read owns the page; this answer still belongs to the action that asked for it.
    if (order.current === mine && latest.current.key === requestKey) setAnswer({ key: requestKey, live });
    return live;
  }, [documentId]);
  useEffect(() => { if (enabled) void recheck(); }, [recheck, key, enabled]);

  return { target: targetOf(answer?.key === key ? answer.live : null, revision), revision, href, recheck };
}
