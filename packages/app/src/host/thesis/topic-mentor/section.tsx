"use client";

// WEB-V16-TEMA-MENTOR: the "Tema rada" section of the shared "Završni rad" panel. The mentor reads the proposal,
// decides (approve; return with a required comment) and sees the versions; the student reads it in topic-student. After a write, and after a 409, the view shows what the server now says.
import { useState } from "react";

import { ActionRow, Button, Dialog, Notice, Tag, TextArea } from "@ductura/ui";

import { useRegion } from "../../settings/region/use-region";
import { createApi } from "../../../../../../src/client/api";
import type { SectionViewProps, ThesisSectionDef } from "../model";
import { useFocusAfterWrite } from "../../shared/actions/focus-after-write";
import { StaleNote, useSectionValue } from "../section-value";
import { allowedDecisions, COMMENT_MAX, decide, type Decision, type Outcome } from "./actions";
import { topicMentorHr as t } from "./messages.hr";
import { readTopic, type Call, type TopicValue } from "./read";

export const say = (o: Outcome) => t[o];

export function TopicMentorView({ documentId, role, value: first, reload, call = createApi() }: SectionViewProps<TopicValue> & { call?: Call }) {
  const region = useRegion("hr");
  const section = useSectionValue(first, () => readTopic(call, documentId), reload);
  const { value } = section;
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const focus = useFocusAfterWrite<HTMLDivElement>(value);
  const [message, setMessage] = useState<Outcome | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [asking, setAsking] = useState<Decision | null>(null);
  const options = allowedDecisions(role, value.state);

  const run = async (decision: Decision) => {
    setBusy(true);
    const o = await decide(call, documentId, role, value, decision, comment);
    setAsking(null);
    setMessage(o);
    focus.answered();
    // A 404 means the work is gone for this reader: the frame must read again and hide the section.
    if (o === "notFound") reload();
    if (o === "saved") { setComment(""); setAttempted(false); }
    if (o === "saved" || o === "conflict" || o === "unknown") await section.refresh();
    setBusy(false);
  };
  // A decision the rules already refuse is told at once, with no question.
  const ask = (decision: Decision) => {
    if (decision === "returned") setAttempted(true);
    const blank = decision === "returned" && comment.trim() === "";
    if (blank || comment.trim().length > COMMENT_MAX) void run(decision); else setAsking(decision);
  };

  const needsComment = attempted && comment.trim() === "";
  return (
    <div>
      <p><Tag tone={value.state === "approved" ? "accent" : "neutral"}>{t.states[value.state]}</Tag></p>
      {value.current === null ? <p>{t.noneYet}</p> : (
        <div data-testid="topic-current">
          <h4>{value.current.title}</h4>
          <p><small>{t.versionLabel} {value.current.version}, {t.proposedOn} {region.date(value.current.proposedAt)}</small></p>
          <p>{value.current.summary === "" ? t.noSummary : value.current.summary}</p>
        </div>
      )}
      {value.decision !== null && (
        <div data-testid="topic-decision">
          <h5>{t.decisionHeading}</h5>
          <p>{value.decision.decision === "approved" ? t.decisionApproved : t.decisionReturned} ({t.versionLabel} {value.decision.version}) {t.decisionOn} {region.date(value.decision.decidedAt)}</p>
          {value.decision.comment !== null && <p>{value.decision.comment}</p>}
        </div>
      )}
      {role === "student" && value.current !== null && <p><small>{t.studentReadOnly}</small></p>}
      {role === "mentor" && options.length > 0 && (
        <div data-testid="topic-controls">
          <TextArea label={t.commentLabel} hint={options.includes("approved") ? `${t.commentHintReturn} ${t.commentHintApprove}` : t.commentHintReturn}
            value={comment} maxLength={COMMENT_MAX + 1}
            error={comment.trim().length > COMMENT_MAX ? t.commentTooLong : needsComment ? t.commentRequired : undefined}
            onChange={(e) => setComment(e.target.value)} />
          <ActionRow>
            {options.includes("approved") && <Button disabled={busy} onClick={() => ask("approved")}>{t.approve}</Button>}
            <Button tone="secondary" disabled={busy} onClick={() => ask("returned")}>
              {value.state === "approved" ? t.returnApproved : t.returnForRework}
            </Button>
          </ActionRow>
          {asking !== null && (
            <Dialog open title={asking === "approved" ? t.approveTitle : t.returnTitle} onClose={() => setAsking(null)} dismissible={!busy}
              actions={<><Button tone="quiet" disabled={busy} onClick={() => setAsking(null)}>{t.cancel}</Button><Button busy={busy} onClick={() => void run(asking)}>{asking === "approved" ? t.approveConfirm : t.returnConfirm}</Button></>}>
              <p>{asking === "approved" ? t.approveExplain : t.returnExplain}</p>
            </Dialog>
          )}
        </div>
      )}
      <h5>{t.historyHeading}</h5>
      {value.history.length === 0 ? <p>{t.noHistory}</p> : (
        <ul>{value.history.map((h) => <li key={h.version}>{t.versionLabel} {h.version}, {region.date(h.proposedAt)}: {h.title}</li>)}</ul>
      )}
      {message !== null && <div ref={focus.ref} tabIndex={-1}><Notice tone={message === "saved" ? "info" : "warn"}>{say(message)}</Notice></div>}
      <StaleNote section={section} />
    </div>
  );
}

export const section: ThesisSectionDef<TopicValue> = {
  id: "topic-mentor",
  order: 10,
  title: t.title,
  // The student has their own section (topic-student) with the proposal form; this one shows nothing to them
  // and sends no request, so the panel never shows the topic twice.
  read: async (documentId, role) => (role === "student" ? { kind: "notFound" } : readTopic(createApi(), documentId)),
  View: (props) => <TopicMentorView {...props} />,
};
