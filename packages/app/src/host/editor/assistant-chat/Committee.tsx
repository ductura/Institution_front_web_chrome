"use client";

// V19: one member of the imagined committee: who asks, the questions, and for the reviewer the assignment's own criteria.
import { useEffect, useState } from "react";

import { createApi } from "@/client/api";
import { OglNote, OglTitleRow } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { useLocale } from "../../../i18n";
import { defaultExerciseCriteria } from "../../exercise-rubric/publication";
import { readRubric, type RubricRead } from "../../student/rubric/read";
import { OglLead, OglRow } from "../ogl-naredbe-b/OglRow";
import { questionsOf, type MemberId } from "./committee";
import { committeeHr as t } from "./committee.messages.hr";
import type { DefenseHeading } from "./DefenseDialog";

/** The assignment's criteria, each as a question; an assignment without them, and a personal work, shows nothing. */
function Criteria({ assignmentId }: { assignmentId: string }) {
  const { exerciseRubricDefaults } = useLocale().app;
  const [read, setRead] = useState<RubricRead | null>(null);
  useEffect(() => {
    let live = true;
    setRead(null);
    void readRubric(createApi(), assignmentId).then((next) => { if (live) setRead(next); });
    return () => { live = false; };
  }, [assignmentId]);
  if (read === null) return <OglNote>{t.criteriaLoading}</OglNote>;
  if (read.kind === "unavailable" || read.kind === "signedOut") return <OglNote>{t.criteriaUnavailable}</OglNote>;
  if (read.kind !== "ok") return null;
  // Version 0 carries message keys; the words are the app's own defaults, as on the rubric card.
  const builtIns = read.version === 0 ? defaultExerciseCriteria(exerciseRubricDefaults) : [];
  return (
    <section aria-label={t.criteria} data-testid="committee-criteria">
      <OglTitleRow title={t.criteria} />
      {read.criteria.map((c) => <OglLead key={c.id} title={builtIns.find((b) => b.id === c.id)?.title ?? c.title}>{t.criterion}</OglLead>)}
    </section>
  );
}

export function Committee({ member, headings, assignmentId, onGo }: {
  member: MemberId; headings: readonly DefenseHeading[]; assignmentId: string; onGo: (pos: number) => void;
}) {
  return (
    <>
      <OglNote>{t.members[member].lead}</OglNote>
      {questionsOf(member, headings).map(({ text, chapter }) => chapter
        ? <OglRow key={text} data-entry={`go:${chapter.pos}`} icon="Lightbulb" title={text} small={t.chapter.replace("{name}", () => chapter.text)} onClick={() => onGo(chapter.pos)} />
        : <OglLead key={text} title={text} />)}
      {member === "reviewer" ? <Criteria assignmentId={assignmentId} /> : null}
      <OglNote>{t.practice}</OglNote>
    </>
  );
}
