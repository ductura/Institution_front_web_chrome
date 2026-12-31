"use client";

// Keep the row and dialog available before the conversation code arrives.
import { Dialog } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useEffect, useMemo, useState } from "react";

import { OglEntry, OglScope } from "@/components/editor/ogl-dialog/parts";
import { createAttachPort } from "./declaration-attach";
import { assistantChatHr as t } from "./messages.hr";
import { StuckQuestions } from "./StuckQuestions";

type Chat = typeof import("./AssistantChatEntry");
export function AssistantChat(props: {
  assignmentId: string; scope: string; readOnly: boolean; editor?: Editor | null;
  /** ED-D-VEZA: the work the transfers are recorded on; absent, nothing is recorded. */
  documentId?: string | null;
}) {
  // This port shares the declaration step code already loaded by the editor.
  const attachPort = useMemo(() => createAttachPort(), []);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<Chat>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open || loaded || failed) return;
    let active = true;
    void import("./AssistantChatEntry").then(
      (module) => { if (active) setLoaded(module); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [open, loaded, failed]);

  return (
    <div data-ogl="">
      <OglEntry icon="PenLine" title={t.entry.title} small={t.entry.small} aria-haspopup="dialog" data-entry="assistant-chat"
        onClick={() => { setFailed(false); setOpen(true); }} />
      {!props.readOnly && props.assignmentId && <StuckQuestions key={JSON.stringify([props.scope, props.assignmentId, props.documentId])} assignmentId={props.assignmentId} />}
      <Dialog open={open} sheet title={t.entry.title} onClose={() => setOpen(false)}>
        <OglScope />
        {loaded ? <loaded.AssistantChatEntry {...props} attachPort={attachPort} key={JSON.stringify([props.scope, props.assignmentId])} />
          : failed ? <div role="alert">{t.errorLead} <button type="button" onClick={() => setFailed(false)}>{t.retry}</button></div>
          : <p role="status">{t.loadingConversation}</p>}
      </Dialog>
    </div>
  );
}
