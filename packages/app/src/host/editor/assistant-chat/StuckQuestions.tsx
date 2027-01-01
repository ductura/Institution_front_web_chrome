"use client";

// EF-35: only the published rules enter this exercise. No draft, editor or chat request.
import { useState } from "react";
import { Details, Dialog } from "@ductura/ui";
import { OglEntry, OglNote, OglScope } from "@/components/editor/ogl-dialog/parts";
import { useAssignmentNotice } from "../assistant-rules/assistant-rules";
import { askablePurposes, summaryOnlyOf } from "./assistant-chat";
import { stuckQuestionsHr as t } from "./stuck-questions.hr";

export function StuckQuestions({ assignmentId }: { assignmentId: string }) {
  const notice = useAssignmentNotice(assignmentId);
  const [open, setOpen] = useState(false);
  if (notice?.kind !== "available" || notice.view.assignmentId !== assignmentId.toLowerCase()) return null;
  const { aiPolicy, aiPurposes } = notice.view;
  if (aiPolicy !== "partially_allowed" && aiPolicy !== "encouraged") return null;

  // Summary-only is a separate permission. It must never expose the ordinary search questions.
  const topics = summaryOnlyOf(notice.view) ? [t.topics.summary]
    : askablePurposes(aiPurposes).flatMap(key => key === "transcription" ? [] : [t.topics[key]]);
  if (!topics.length) return null;

  return <>
    <OglEntry icon="ListChecks" title={t.title} small={t.small} aria-haspopup="dialog" onClick={() => setOpen(true)} />
    <Dialog open={open} sheet title={t.title} onClose={() => setOpen(false)}>
      <OglScope />
      <OglNote>{t.note}</OglNote>
      {topics.map(({ label, questions }) => (
        <Details key={label} summary={label} open={topics.length === 1}>
          <ol>{questions.slice(0, aiPolicy === "encouraged" ? 3 : 2).map(question => <li key={question}>{question}</li>)}</ol>
        </Details>
      ))}
    </Dialog>
  </>;
}
