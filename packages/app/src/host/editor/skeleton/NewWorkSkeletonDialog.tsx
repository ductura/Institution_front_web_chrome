"use client";

// WEB-KOSTUR-RADA: the student sees the parts and confirms; nothing is inserted before the confirmation.
import { useState } from "react";
import type { Editor } from "@tiptap/core";

import { OglButton, OglFoot, OglModal } from "@/components/editor/ogl-modal/OglModal";

import type { RuleProfile } from "../rules/profiles";
import { newWorkSkeletonMessages as t } from "./messages.hr";
import { applyNewWorkSkeleton, skeletonHeadings } from "./new-work-skeleton";
import { RubricCriteria, useRubric } from "./RubricCriteria";

/** The confirmation refuses when the work got text under the dialog (the node ids the editor mints after opening are not a change). */
export function NewWorkSkeletonDialog({ editor, profile, assignmentId, onClose, onDone }: { editor: Editor; profile: RuleProfile | null; assignmentId?: string; onClose: () => void; onDone?: () => void }) {
  const [error, setError] = useState<string>();
  const rubric = useRubric(assignmentId);
  const confirm = () => {
    const criteria = rubric?.kind === "ok" ? rubric.criteria.map((criterion) => criterion.title) : [];
    if (applyNewWorkSkeleton(editor, profile, criteria) === null) { setError(t.applyError); return; }
    onDone?.();
    onClose();
  };
  return (
    <OglModal title={t.title} error={error} onClose={onClose}>
      <p>{t.intro}</p>
      {profile && <p>{t.profileLine(profile.label)}</p>}
      <p>{t.partsHeading}</p>
      <ol>{skeletonHeadings(profile).map((title, i) => <li key={`${i}:${title}`}>{title}</li>)}</ol>
      {assignmentId && <RubricCriteria read={rubric} />}
      <p>{t.undo}</p>
      <OglFoot>
        <OglButton kind="quiet" onClick={onClose}>{t.cancel}</OglButton>
        <OglButton kind="primary" icon="Check" disabled={Boolean(assignmentId) && !rubric} onClick={confirm}>{t.confirm}</OglButton>
      </OglFoot>
    </OglModal>
  );
}
