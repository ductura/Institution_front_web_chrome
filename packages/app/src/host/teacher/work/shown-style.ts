"use client";

import { useEffect, useMemo, useState } from "react";

import { effectiveStyle, type EffectiveStyle } from "../../editor/bibliography/student/styled-entries";
import { readFrame } from "../n06/read";
import { readRounds } from "../n06/submission-rounds";
import { useSubmissionStyle } from "../submissions/use-submission-style";
import type { SubmissionTarget } from "./shown-submission";

/** How long submitted text waits for its submission to be named, before it is shown in the default style with a notice. */
export const NAME_WAIT_MS = 10_000;

export type ShownStyle =
  /** The text was not submitted: it is drawn as it always was. */
  | { readonly kind: "draft" }
  | { readonly kind: "waiting" }
  /** `failed`: the style is not known, so `style` is the default one and the page says so. */
  | { readonly kind: "ready"; readonly style: EffectiveStyle; readonly failed: boolean; readonly newerPrint: boolean };

/** The submission whose text has this revision. A repeated revision belongs to its newest attempt that was not withdrawn. */
async function submissionOfRevision(documentId: string, revision: number): Promise<string | null> {
  const frame = await readFrame(documentId, undefined, false);
  if (frame.kind !== "ready") return null;
  const rounds = await readRounds(documentId, frame.facts.assignmentId);
  return rounds.kind === "ready" ? rounds.data.find((round) => round.readable && round.revision === revision)?.submissionId ?? null : null;
}

/**
 * The citation style of the submitted text on the live screen (D-332). It belongs to the submission of that text:
 * the one `target` confirms, or, for a returned work and a text that is no longer the newest, the one with its revision.
 */
export function useShownStyle(documentId: string, { submitted, returned, hash, revision, target, submissionAttempt }: {
  submitted: boolean; returned: boolean; hash: string | null; submissionAttempt?: number; revision: number | null; target: SubmissionTarget;
}): ShownStyle {
  const shown = submitted || returned;
  const text = `${documentId}|${hash}|${submissionAttempt ?? ""}`;
  const named = submitted && target.kind === "ready" ? target.id : undefined;
  // `id: null`: the submission of this text could not be found.
  const [held, setHeld] = useState<{ readonly text: string; readonly id: string | null } | null>(null);
  useEffect(() => { if (named !== undefined) setHeld({ text, id: named }); }, [text, named]);
  const found = held?.text === text ? held.id : undefined;
  const id = named ?? (shown ? found ?? undefined : undefined);

  const search = shown && named === undefined && found === undefined && target.kind !== "checking" ? revision : null;
  useEffect(() => {
    if (search === null) return;
    let live = true;
    void submissionOfRevision(documentId, search).catch(() => null).then((answer) => { if (live) setHeld({ text, id: answer }); });
    return () => { live = false; };
  }, [documentId, text, search]);

  const open = shown && id === undefined && found === undefined;
  const [late, setLate] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => setLate(text), NAME_WAIT_MS);
    return () => clearTimeout(timer);
  }, [open, text]);

  const read = useSubmissionStyle(documentId, id);
  return useMemo((): ShownStyle => {
    if (!shown) return { kind: "draft" };
    if (read === null || (open && late !== text)) return { kind: "waiting" };
    return { kind: "ready", style: effectiveStyle(read), failed: read.kind === "error", newerPrint: read.newerPrint === true };
  }, [shown, read, open, late, text]);
}
