"use client";

import { Button } from "@ductura/ui";

import { LoadAlert } from "../../states/States";
import { shownSubmissionHr as t } from "./shown-submission.messages.hr";
import { boundOf, type ShownSubmission, type Verdict } from "./shown-submission";

/**
 * Why a grade or a level cannot be saved for the work on screen, with a way to the newest submission. The input stays
 * in the form; the teacher alone decides to use it for the work now shown (`onContinue`), and then saves it.
 */
export function SubmissionNotice({ verdict, submission, onContinue }: {
  verdict: Verdict; submission: ShownSubmission; onContinue?: () => void;
}) {
  if (verdict === "ok") return null;
  if (verdict === "checking") return <p role="status">{t.checking}</p>;
  if (verdict === "unshown") return <p role="status">{t.unshown} <a href={submission.href} target="_blank" rel="noopener noreferrer">{t.open}</a></p>;
  if (verdict === "unknown") return <LoadAlert body={t.unknown} retry={{ label: t.retry, onRetry: () => void submission.recheck() }} />;
  const shown = boundOf(submission.target) !== undefined;
  return <>
    <LoadAlert body={<>
      {t[verdict]}{" "}
      {shown ? t.nowShown : <a href={submission.href} target="_blank" rel="noopener noreferrer">{t.open}</a>}
    </>} />
    {shown && onContinue && <Button type="button" onClick={onContinue}>{t.useInput}</Button>}
  </>;
}
