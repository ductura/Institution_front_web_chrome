"use client";

// WEB-KOSTUR-RADA: the student sees the parts and confirms; nothing is inserted before the confirmation.
import { useState } from "react";
import { Button, Dialog } from "@ductura/ui";
import type { Editor } from "@tiptap/core";

import type { RuleProfile } from "../rules/profiles";
import { newWorkSkeletonMessages as t } from "./messages.hr";
import { applyNewWorkSkeleton, skeletonHeadings } from "./new-work-skeleton";

/** The confirmation refuses when the work got text under the dialog (the node ids the editor mints after opening are not a change). */
export function NewWorkSkeletonDialog({ editor, profile, onClose, onDone }: { editor: Editor; profile: RuleProfile | null; onClose: () => void; onDone?: () => void }) {
  const [error, setError] = useState<string>();
  const confirm = () => {
    if (applyNewWorkSkeleton(editor, profile) === null) { setError(t.applyError); return; }
    onDone?.();
    onClose();
  };
  return (
    <Dialog open sheet title={t.title} error={error} onClose={onClose} actions={<>
      <Button tone="quiet" onClick={onClose}>{t.cancel}</Button>
      <Button onClick={confirm}>{t.confirm}</Button>
    </>}>
      <p>{t.intro}</p>
      {profile && <p>{t.profileLine(profile.label)}</p>}
      <p>{t.partsHeading}</p>
      <ol>{skeletonHeadings(profile).map((title, i) => <li key={`${i}:${title}`}>{title}</li>)}</ol>
    </Dialog>
  );
}
