"use client";

// WEB-KOSTUR-RADA: the student sees the parts and confirms; nothing is inserted before the confirmation.
import { useState } from "react";
import type { Editor } from "@tiptap/core";

import { OglButton, OglFoot, OglModal } from "@/components/editor/ogl-modal/OglModal";

import type { RuleProfile } from "../rules/profiles";
import { newWorkSkeletonMessages as t } from "./messages.hr";
import { applyNewWorkSkeleton, skeletonHeadings } from "./new-work-skeleton";
import { RubricCriteria } from "./RubricCriteria";

/** The confirmation refuses when the work got text under the dialog (the node ids the editor mints after opening are not a change). */
export function NewWorkSkeletonDialog({ editor, profile, assignmentId, onClose, onDone }: { editor: Editor; profile: RuleProfile | null; assignmentId?: string; onClose: () => void; onDone?: () => void }) {
  const [error, setError] = useState<string>();
  const confirm = () => {
    if (applyNewWorkSkeleton(editor, profile) === null) { setError(t.applyError); return; }
    onDone?.();
    onClose();
  };
  return (
    <OglModal title={t.title} error={error} onClose={onClose}>
      <p>{t.intro}</p>
      {profile && <p>{t.profileLine(profile.label)}</p>}
      <p>{t.partsHeading}</p>
      <ol>{skeletonHeadings(profile).map((title, i) => <li key={`${i}:${title}`}>{title}</li>)}</ol>
      {assignmentId && <RubricCriteria assignmentId={assignmentId} />}
      <p>{t.undo}</p>
      <OglFoot>
        <OglButton kind="quiet" onClick={onClose}>{t.cancel}</OglButton>
        <OglButton kind="primary" icon="Check" onClick={confirm}>{t.confirm}</OglButton>
      </OglFoot>
    </OglModal>
  );
}
