"use client";

import { Button, Card, DataTable, Dialog, LinkArrow, PageFrame, PageState, TextArea, TextField } from "@ductura/ui";
import { useEffect, useState, type ReactNode } from "react";

import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";
import { useFocusAfterWrite } from "../../shared/actions/focus-after-write";
import { interviewCriterion } from "../../shared/interview-criterion.hr";
import { NotFoundState } from "../../states/States";
import frameStyles from "../shell/teacher-frame.module.css";
import stack from "../work/card-stack.module.css";
import CloseQuestion, { type ClosingDraft } from "./CloseQuestion";
import { interviewMessages as text } from "./messages.hr";
import { appointmentLine, dateHr, failureMessage, isInvited, momentHr, orderedQuestions, paragraphLabel, paragraphRefOf, pdfBytes, questionError, zagrebToIso } from "./model";
import SuggestQuestions from "./SuggestQuestions";
import { momentLink, momentRevision } from "../../shared/replay-entry/moment-link";
import MomentQuestions, { type MomentPort } from "../../shared/moment-questions/MomentQuestions";
import { momentQuestionsHr } from "../../shared/moment-questions/messages.hr";
import type { InterviewOutcome, InterviewPreparation, InterviewQuestion, InterviewTeacherPort } from "./port";

const questionCell = (replayHref: string) => function cell(question: InterviewQuestion) {
  const { questionText, closing, criterion } = question;
  const label = interviewCriterion(criterion);
  const moment = momentLink(momentRevision(question), replayHref);
  return (
    <div className={stack.stack} style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
      <div>{questionText}</div>
      {label && <div>{label}</div>}
      {moment && <a href={moment}>{text.atMoment}</a>}
      {closing && (
        <>
          <div>
            <strong>{text.closed(momentHr(closing.closedAt))}</strong>{" "}
            {closing.systemError ? text.closedSystemError : text.closedNoSystemError}
          </div>
          <div>{text.closedReason(closing.reason)}</div>
        </>
      )}
    </div>
  );
};

type Fault = "unavailable" | "notFound" | "signedOut";
/** Where a message stands: under the invitation, under the questions or in the appointment card. */
type Scope = "invite" | "question" | "appointment";
type Notice = { readonly scope: Scope; readonly text: string };

type Props = {
  port: InterviewTeacherPort;
  documentId: string;
  workHref: string;
  summaryHref: string;
  /** Present only when the "Podrijetlo teksta" page exists (WEB-0911). */
  originHref?: string;
  /** Questions from the record of the work (R-14); without it the card is not drawn. */
  moments?: { readonly port: MomentPort; readonly replayHref: string };
};

/**
 * N-14 "Priprema za razgovor" (WEB-1530): the teacher prepares a talk about the work. The page
 * shows the process summary link, the student's explanations, the questions (the student sees them
 * too), attachments and the appointment. It never records an outcome, grade, sanction or suspicion.
 */
export default function InterviewPage({ port, documentId, workHref, summaryHref, originHref, moments }: Props) {
  const [prep, setPrep] = useState<InterviewPreparation | null>(null);
  const [fault, setFault] = useState<Fault | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [adding, setAdding] = useState(false);
  const [question, setQuestion] = useState("");
  const [paragraph, setParagraph] = useState("");
  const [place, setPlace] = useState("");
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [heldDay, setHeldDay] = useState("");
  const [formError, setFormError] = useState<string | undefined>();
  const [closingId, setClosingId] = useState<string | null>(null);
  const [closings, setClosings] = useState<Readonly<Record<string, ClosingDraft>>>({});
  const questionsFocus = useFocusAfterWrite<HTMLDivElement>(prep);

  useEffect(() => {
    let live = true;
    void port.read(documentId).then((out) => {
      if (!live) return;
      if (out.kind === "ok") { setPrep(out.value); setFault(null); } else setFault(out.kind === "signedOut" || out.kind === "notFound" ? out.kind : "unavailable");
    }).catch(() => { if (live) setFault("unavailable"); });
    return () => { live = false; };
  }, [port, documentId, attempt]);

  const reload = () => { setPrep(null); setFault(null); setAttempt((n) => n + 1); };

  /** Success is shown only after the server confirms (B-6); the page then reads the state again. */
  const act = async (scope: Scope, request: () => Promise<InterviewOutcome<unknown>>, after?: () => void) => {
    setNotice(null);
    const out = await request().catch((): InterviewOutcome<unknown> => ({ kind: "unavailable" }));
    if (out.kind === "ok") { after?.(); setNotice({ scope, text: text.saved }); setAttempt((n) => n + 1); return; }
    // A write without a usable answer may be on the server: the teacher checks before trying again.
    const message = out.kind === "unavailable" ? text.unconfirmed : failureMessage(out);
    setNotice(message === null ? null : { scope, text: message });
  };

  /** What the server holds now, without taking the page away when that read fails. */
  const readAgain = async () => {
    const out = await port.read(documentId).catch((): InterviewOutcome<never> => ({ kind: "unavailable" }));
    if (out.kind !== "ok") return null;
    setPrep(out.value);
    return out.value;
  };

  const download = async () => {
    setNotice(null);
    const out = await port.pdf(documentId).catch((): InterviewOutcome<never> => ({ kind: "unavailable" }));
    if (out.kind !== "ok") {
      const message = failureMessage(out);
      setNotice(message === null ? null : { scope: "invite", text: message });
      return;
    }
    downloadBlob(new Blob([pdfBytes(out.value)], { type: "application/pdf" }), out.value.filename);
    setNotice({ scope: "invite", text: text.pdfReady });
  };

  const frame = (body?: ReactNode) => (
    <div className={`${frameStyles.compact} ${frameStyles.calm}`}>
      <PageFrame title={text.title} lede={text.notice} back={{ href: workHref, label: text.backToWork }}>{body}</PageFrame>
    </div>
  );

  // 401: the shell leads to the AAI@EduHr sign-in, so the page says nothing. 404: "Stranica ne postoji".
  if (fault === "signedOut") return frame();
  if (fault === "notFound") return <NotFoundState title={text.notFound} />;
  if (fault === "unavailable") return frame(<PageState kind="error" text={text.unavailable} retryLabel={text.retry} onRetry={reload} />);
  if (prep === null) return frame(<PageState kind="loading" label={text.loading} />);
  const invited = isInvited(prep);
  const rows = orderedQuestions(prep.questions);
  const submitQuestion = () => {
    const error = questionError(question);
    const ref = paragraphRefOf(paragraph);
    if (error !== null) { setFormError(error); return; }
    if (!ref.ok) { setFormError(text.paragraphInvalid); return; }
    setFormError(undefined);
    void act("question", () => port.addQuestion(documentId, { paragraphRef: ref.value, questionText: question.trim() }),
      () => { setAdding(false); setQuestion(""); setParagraph(""); });
  };
  const submitAppointment = () => {
    const at = zagrebToIso(day, time);
    if (place.trim() === "" || at === null) { setNotice({ scope: "appointment", text: text.appointmentFieldsEmpty }); return; }
    void act("appointment", () => port.setAppointment(documentId, { place: place.trim(), at }));
  };

  const draftClosing = (id: string, draft: ClosingDraft | null) => setClosings(({ [id]: _old, ...rest }) => (draft === null ? rest : { ...rest, [id]: draft }));

  return frame(
    <>
      <Card level={2} title={text.inviteTitle}>
        <div className={stack.stack}>
          <div className={stack.acts}>
            <Button tone="quiet" onClick={() => void download()}>{text.exportPdf}</Button>
            <Button disabled={invited} onClick={() => setConfirming(true)}>{text.invite}</Button>
          </div>
          <p>{invited && prep.invitedAt !== null ? text.invited(momentHr(prep.invitedAt)) : text.notInvited}</p>
          <Message notice={notice} scope="invite" />
        </div>
      </Card>
      <Dialog open={confirming} title={text.confirmTitle} onClose={() => setConfirming(false)}
        actions={<>
          <Button tone="secondary" onClick={() => setConfirming(false)}>{text.cancel}</Button>
          <Button onClick={() => { setConfirming(false); void act("invite", () => port.invite(documentId)); }}>{text.confirmSend}</Button>
        </>}>
        <p>{text.confirmBody}</p>
      </Dialog>

      <Card level={2} title={text.summaryTitle}>
        <div className={stack.stack}>
          <p>{text.summaryNote}</p>
          <p><a href={summaryHref}>{text.summaryLink}<LinkArrow /></a></p>
          {originHref !== undefined && <p><a href={originHref}>{text.originLink}<LinkArrow /></a></p>}
        </div>
      </Card>

      <Card level={2} title={text.explanationsTitle} empty={prep.explanations.length === 0 ? text.explanationsNone : undefined}>
        {prep.explanations.length > 0 && (
          <ul className={stack.stack}>
            {prep.explanations.map((e) => (
              <li key={e.id} style={{ overflowWrap: "anywhere" }}>
                <strong>{e.questionId === null ? text.explanationGeneral : (prep.questions.find((q) => q.id === e.questionId)?.questionText ?? text.explanationGeneral)}</strong>
                <p>{e.text}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card level={2} title={text.partsTitle}>
        <div className={stack.stack} ref={questionsFocus.ref} tabIndex={-1}>
          <DataTable<InterviewQuestion>
            caption={text.partsCaption}
            rowKey={(q) => q.id}
            rows={rows}
            empty={text.partsEmpty}
            columns={[
              { id: "paragraph", header: text.colParagraph, rowHeader: true, cell: (q) => paragraphLabel(q.paragraphRef) },
              { id: "how", header: text.colHow, cell: (q) => (q.mine ? text.howTeacher : text.howOther) },
              { id: "question", header: text.colQuestion, cell: questionCell(`${workHref}/reprodukcija`) },
              { id: "remove", header: text.colAction, cell: (q) => (q.closing || !(q.mine || invited) ? null : (
                <div className={stack.acts}>
                  {q.mine && <Button tone="quiet" onClick={() => void act("question", () => port.removeQuestion(documentId, q.id))}>{text.remove}</Button>}
                  {invited && <Button tone="quiet" onClick={() => { setNotice(null); setClosingId(q.id); }}>{text.close}</Button>}
                </div>
              )) },
            ]}
          />
          <CloseQuestion key={closingId} port={port} documentId={documentId} questions={prep.questions} questionId={closingId} drafts={closings} onDraft={draftClosing} readAgain={readAgain}
            onDismiss={() => setClosingId(null)}
            onClosed={() => { setClosingId(null); setNotice({ scope: "question", text: text.saved }); setAttempt((n) => n + 1); questionsFocus.answered(); }} />
          <p>{invited ? text.studentSeesThem : text.studentSeesThemLater}</p>
          {adding ? (
            <div className={stack.stack}>
              <TextField label={text.paragraphLabel} hint={text.paragraphHint} value={paragraph} onChange={(e) => setParagraph(e.target.value)} />
              <TextArea label={text.questionLabel} value={question} error={formError} onChange={(e) => setQuestion(e.target.value)} />
              <div className={stack.acts}>
                <Button onClick={submitQuestion}>{text.saveQuestion}</Button>
                <Button tone="quiet" onClick={() => { setAdding(false); setFormError(undefined); }}>{text.cancel}</Button>
              </div>
            </div>
          ) : <div className={stack.acts}><Button tone="quiet" onClick={() => setAdding(true)}>{text.addQuestion}</Button></div>}
          <Message notice={notice} scope="question" />
          {moments && (
            <MomentQuestions port={moments.port} documentId={documentId} replayHref={moments.replayHref} note={momentQuestionsHr.intro}
              action={(q) => (rows.some((saved) => saved.questionText === q.text)
                ? <span>{momentQuestionsHr.saved}</span>
                : <Button tone="quiet" onClick={() => void act("question", () => port.addQuestion(documentId, { paragraphRef: null, questionText: q.text }))}>{momentQuestionsHr.save}</Button>)} />
          )}
          <SuggestQuestions port={port} documentId={documentId}
            keep={async (questionText) => {
              const out = await port.addQuestion(documentId, { paragraphRef: null, questionText });
              if (out.kind === "ok") setAttempt((n) => n + 1);
              return out;
            }} />
        </div>
      </Card>

      <Card level={2} title={text.attachmentsTitle}>
        <div className={stack.stack}>
          <p>{text.attachmentsNone}</p>
          <p>{text.attachmentsNote}</p>
        </div>
      </Card>

      <Card level={2} title={text.appointmentTitle}>
        <div className={stack.stack}>
          <p>{appointmentLine(prep)}</p>
          <TextField label={text.placeLabel} value={place} onChange={(e) => setPlace(e.target.value)} />
          <TextField label={text.dateLabel} type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          <TextField label={text.timeLabel} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          <div className={stack.acts}><Button onClick={submitAppointment}>{text.saveAppointment}</Button></div>
          {prep.heldOn !== null ? <p role="status">{text.heldOn(dateHr(prep.heldOn))}</p> : (
            <div className={stack.stack}>
              <TextField label={text.heldLabel} type="date" value={heldDay} onChange={(e) => setHeldDay(e.target.value)} />
              <div className={stack.acts}>
                <Button tone="secondary" disabled={!invited} onClick={() => (heldDay === "" ? setNotice({ scope: "appointment", text: text.heldEmpty }) : void act("appointment", () => port.markHeld(documentId, heldDay)))}>{text.markHeld}</Button>
              </div>
            </div>
          )}
          <Message notice={notice} scope="appointment" />
          <p>{text.outcomeNote}</p>
        </div>
      </Card>
    </>,
  );
}
/** A message from an action, shown under the button it belongs to (N-14). */
function Message({ notice, scope }: { notice: Notice | null; scope: Scope }) {
  return notice !== null && notice.scope === scope ? <p role="status">{notice.text}</p> : null;
}
