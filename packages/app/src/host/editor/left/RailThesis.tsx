"use client";

// ED-PROTO-JEDNAKO (L6): the thesis in the rail, under the search and above the work's title (prototype rail.js
// `thesis`): a dashed button that shows the sentence (two lines at most) or "+ Teza ili istraživačko pitanje".
// It was in the chapter sheet; the one place it is kept is the same, `thread.question` on this device, so the
// writing help, the thread and the wizard read it as before. Nothing here enters the text, the export or a submission.
import { useRef, useState } from "react";
import { Dialog, TextArea } from "@ductura/ui";

import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { Foot } from "../shell/sample-parts";
import { EMPTY_THREAD, parseThread } from "./left-model";
import { leftHr as t } from "./messages.hr";
import { useDeviceValue, useEditorRead } from "./use-left";

export function RailThesis({ workId }: { workId: string }) {
  const editor = useLocalEditor();
  const live = useEditorRead(editor, (i) => i.isEditable, false);
  const [thread, setThread] = useDeviceValue("thread", workId, parseThread, EMPTY_THREAD);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const save = () => { setThread({ ...thread, question: draft.trim() }); setEditing(false); };

  // The sentence is written in a dialog of the sample's look, no longer in a field that unfolds in the panel.
  return (
    <div data-rail-thesis="">
      <button type="button" className="rail-thesis" title={t.thesis.railTitle} disabled={!live} aria-haspopup="dialog"
        aria-label={thread.question ? `${t.thesis.label}: ${thread.question}. ${t.thesis.edit}` : t.thesis.addInRail}
        onClick={() => { setDraft(thread.question); setEditing(true); }}>
        <span>{thread.question || t.thesis.addInRail}</span>
      </button>
      {editing ? (
        <Dialog open sheet title={t.thesis.label} onClose={() => setEditing(false)} initialFocus={field}>
          <TextArea ref={field} label={t.thesis.label} hint={t.thesis.hint} rows={3} value={draft} maxLength={2000}
            onChange={(e) => setDraft(e.currentTarget.value)} />
          <Foot cancel={t.thesis.cancel} onCancel={() => setEditing(false)} label={t.thesis.save} icon="Check" onPrimary={save} />
        </Dialog>
      ) : null}
    </div>
  );
}
