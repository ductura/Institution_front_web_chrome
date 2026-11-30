"use client";

// ED-PROTO-JEDNAKO (L6): the thesis in the rail, under the search and above the work's title (prototype rail.js
// `thesis`): a dashed button that shows the sentence (two lines at most) or "+ Teza ili istraživačko pitanje".
// It was in the chapter sheet; the one place it is kept is the same, `thread.question` on this device, so the
// writing help, the thread and the wizard read it as before. Nothing here enters the text, the export or a submission.
import { useState } from "react";
import { TextArea } from "@ductura/ui";

import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { EMPTY_THREAD, parseThread } from "./left-model";
import { leftHr as t } from "./messages.hr";
import { useDeviceValue, useEditorRead } from "./use-left";

export function RailThesis({ workId }: { workId: string }) {
  const editor = useLocalEditor();
  const live = useEditorRead(editor, (i) => i.isEditable, false);
  const [thread, setThread] = useDeviceValue("thread", workId, parseThread, EMPTY_THREAD);
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <div data-rail-thesis="">
        <TextArea label={t.thesis.label} hint={t.thesis.hint} rows={3} defaultValue={thread.question} maxLength={2000}
          onBlur={(e) => { setThread({ ...thread, question: e.currentTarget.value.trim() }); setEditing(false); }} autoFocus />
      </div>
    );
  }
  return (
    <div data-rail-thesis="">
      <button type="button" className="rail-thesis" title={t.thesis.railTitle} disabled={!live}
        aria-label={thread.question ? `${t.thesis.label}: ${thread.question}. ${t.thesis.edit}` : t.thesis.addInRail}
        onClick={() => setEditing(true)}>
        <span>{thread.question || t.thesis.addInRail}</span>
      </button>
    </div>
  );
}
