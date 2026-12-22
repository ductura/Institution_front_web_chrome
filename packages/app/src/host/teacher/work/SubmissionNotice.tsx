"use client";

import { Button } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { LoadAlert } from "../../states/States";
import { shownSubmissionHr as t } from "./shown-submission.messages.hr";
import { boundOf, type ShownSubmission, type Verdict } from "./shown-submission";

/**
 * Why a grade or a level cannot be saved for the work on screen, with a way to the newest submission. The input stays
 * in the form; the teacher alone decides to use it for the work now shown (`onContinue`), and then saves it.
 * `unsure`: an earlier send of this input got no answer, so the notice may not say that nothing was saved.
 */
export function SubmissionNotice({ verdict, submission, unsure = false, onContinue }: {
  verdict: Verdict; submission: ShownSubmission; unsure?: boolean; onContinue?: () => void;
}) {
  const [kept, setKept] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  // The button goes away with the notice, so the focus moves to the sentence that takes its place.
  useEffect(() => { if (kept) note.current?.focus(); }, [kept]);
  useEffect(() => { if (verdict !== "ok") setKept(false); }, [verdict]);

  const retry = { label: t.retry, onRetry: () => void submission.recheck() };
  const texts = unsure ? { ...t, ...t.unsure } : t;
  if (verdict === "ok") return kept ? <p ref={note} tabIndex={-1} role="status">{t.kept}</p> : null;
  if (verdict === "checking") return <p role="status">{t.checking}</p>;
  if (verdict === "unshown") return <>
    <p role="status">{t.unshown} <a href={submission.href} target="_blank" rel="noopener noreferrer">{t.open}</a></p>
    <Button type="button" onClick={retry.onRetry}>{retry.label}</Button>
  </>;
  if (verdict === "unknown") return <LoadAlert body={texts.unknown} retry={retry} />;
  const shown = boundOf(submission.target) !== undefined;
  return <>
    <LoadAlert body={<>
      {texts[verdict]}{" "}
      {shown ? t.nowShown : <a href={submission.href} target="_blank" rel="noopener noreferrer">{t.open}</a>}
    </>} />
    {shown && onContinue && <Button type="button" onClick={() => { setKept(true); onContinue(); }}>{t.useInput}</Button>}
  </>;
}
