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
 * `draft`: the caller's sentence for a work that was not submitted, when that alone keeps its form closed.
 */
export function SubmissionNotice({ verdict, submission, unsure = false, draft, onContinue }: {
  verdict: Verdict; submission: ShownSubmission; unsure?: boolean; draft?: string; onContinue?: () => void;
}) {
  const [kept, setKept] = useState(false);
  /** How many times the teacher asked again and got an answer. */
  const [asked, setAsked] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  // The pressed button may go away with its notice, so the focus moves to the text that takes its place.
  useEffect(() => {
    if ((kept || asked > 0) && (document.activeElement ?? document.body) === document.body) box.current?.focus();
  }, [kept, asked]);
  useEffect(() => { if (verdict !== "ok") setKept(false); }, [verdict]);

  const recheck = async () => { await submission.recheck(); setAsked((n) => n + 1); };
  const body = noticeBody();
  return body === null ? null : <div ref={box} tabIndex={-1}>{body}</div>;

  function noticeBody() {
    const again = <Button type="button" onClick={() => void recheck()}>{t.retry}</Button>;
    const open = <a href={submission.href} target="_blank" rel="noopener noreferrer">{t.open}</a>;
    const texts = unsure ? { ...t, ...t.unsure } : t;
    if (verdict === "ok") {
      if (draft !== undefined && submission.target.kind === "none") return <><p role="status">{draft}</p>{again}</>;
      return kept || asked > 0 ? <p role="status">{kept ? t.kept : t.checked}</p> : null;
    }
    if (verdict === "checking") return <p role="status">{t.checking}</p>;
    if (verdict === "unshown") return <><p role="status">{t.unshown} {open}</p>{again}</>;
    if (verdict === "unknown") return <LoadAlert body={texts.unknown} retry={{ label: t.retry, onRetry: () => void recheck() }} />;
    const shown = boundOf(submission.target) !== undefined;
    return <>
      <LoadAlert body={<>{texts[verdict]}{" "}{shown ? t.nowShown : open}</>} />
      {verdict === "withdrawn" && again}
      {shown && onContinue && <Button type="button" onClick={() => { setKept(true); onContinue(); }}>{t.useInput}</Button>}
    </>;
  }
}
