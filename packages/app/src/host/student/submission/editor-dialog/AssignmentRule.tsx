"use client";

// R-18: what the assignment allows, in one line above what the student declared. No comparison and no conclusion.
import { useEffect, useState } from "react";

import type { StudentNoticeRead } from "../../../../../../../src/client/student-notice.ts";
import { noticeText } from "../../enrol/messages.hr";
import { detailsOf, detailsOnce } from "../../home/details";
import { OglNote } from "../../../../../../../src/components/editor/ogl-dialog/parts";
import { editorSubmitText as t } from "./messages.hr";

export default function AssignmentRule({ assignmentId, read = detailsOnce }: {
  readonly assignmentId: string;
  readonly read?: (assignmentId: string) => Promise<StudentNoticeRead>;
}) {
  const [level, setLevel] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setLevel(null);
    void read(assignmentId).then((found) => {
      const details = detailsOf(found);
      if (live && details.kind === "ready" && Object.hasOwn(noticeText.level, details.ai)) {
        setLevel(noticeText.level[details.ai as keyof typeof noticeText.level]);
      }
    }, () => {});
    return () => { live = false; };
  }, [assignmentId, read]);
  return level === null ? null : <OglNote>{t.assignmentRule} {level}</OglNote>;
}
