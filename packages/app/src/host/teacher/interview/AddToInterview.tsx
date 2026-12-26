"use client";

import { Button, LinkArrow, TextArea } from "@ductura/ui";
import { useRef, useState } from "react";

import { addToInterviewHr as t } from "./add-to-interview.messages.hr";
import styles from "./add-to-interview.module.css";
import { interviewMessages } from "./messages.hr";
import { failureMessage, questionError } from "./model";
import { interviewPort, type InterviewOutcome, type InterviewTeacherPort } from "./port";

/** OC-54: a question for the interview about the marked paragraph, over the route the interview page already uses. */
export function AddToInterview({ documentId, paragraph, interviewHref, port = interviewPort }: {
  documentId: string; paragraph: number; interviewHref: string; port?: InterviewTeacherPort;
}) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<{ added: boolean; text: string | null } | null>(null);
  const sending = useRef(false);

  const save = async () => {
    const invalid = questionError(question);
    if (invalid !== null) { setError(invalid); return; }
    if (sending.current) return;
    sending.current = true;
    setError(undefined);
    setResult(null);
    const out = await port.addQuestion(documentId, { paragraphRef: String(paragraph), questionText: question.trim() })
      .catch((): InterviewOutcome<unknown> => ({ kind: "unavailable" }));
    sending.current = false;
    if (out.kind === "ok") { setOpen(false); setQuestion(""); setResult({ added: true, text: t.added }); return; }
    // A write without a usable answer may be on the server: the teacher checks before trying again.
    setResult({ added: false, text: out.kind === "unavailable" ? interviewMessages.unconfirmed : failureMessage(out) });
  };

  return (
    <fieldset data-add-to-interview="" className={styles.group} aria-label={t.add}>
      {open ? <>
        <p className="note">{t.place(paragraph)}</p>
        <TextArea label={t.question} rows={3} value={question} error={error} onChange={(event) => setQuestion(event.target.value)} />
        <span className={styles.row}>
          <Button type="button" onClick={() => void save()}>{t.save}</Button>
          <Button type="button" tone="quiet" onClick={() => { setOpen(false); setError(undefined); }}>{t.cancel}</Button>
        </span>
      </> : <Button type="button" tone="secondary" onClick={() => { setOpen(true); setResult(null); }}>{t.add}</Button>}
      <p role="status" aria-live="polite">{result?.text}</p>
      {result?.added && <p><a href={interviewHref}>{t.open}<LinkArrow /></a></p>}
    </fieldset>
  );
}
