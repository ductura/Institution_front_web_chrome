"use client";

/**
 * The sample's "Osobni isječak" (tools.js `stash`): a field with the selected text, or the paragraph at the cursor, that is
 * kept among the work's snippets on this device. The text stays in the work; "Odloži" is the action that takes it out.
 */
import type { Editor } from "@tiptap/core";
import { useRef, useState } from "react";

import { OglButton, OglField, OglFoot, OglIcon, OglModal } from "@/components/editor/ogl-modal/OglModal";

import { useStudentToast } from "../../student/toast/StudentToasts";
import { leftHr } from "../left/messages.hr";
import { MAX_STASH, MAX_STASH_TEXT, parseStash, stashAdd, type StashItem } from "../left/left-model";
import { useDeviceValue } from "../left/use-left";

const t = {
  title: "Osobni isječak",
  text: "Tekst isječka",
  cancel: "Odustani",
  confirm: "Potvrdi",
  empty: "Dodaj tekst isječka.",
  kept: "Isječak je spremljen.",
  notKept: "Isječak nije spremljen jer ga ovaj preglednik ne može spremiti.",
} as const;

const NONE: StashItem[] = [];
const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;

/** The selected text, else the text of the paragraph at the cursor. */
function startingText(editor: Editor): string {
  const { from, to, empty, $from } = editor.state.selection;
  return empty ? $from.parent.textContent : editor.state.doc.textBetween(from, to, " ", " ");
}

export function StashDialog({ editor, workId, onClose }: { editor: Editor; workId: string; onClose: () => void }) {
  const [stash, setStash] = useDeviceValue("stash", workId, parseStash, NONE, "discard");
  const [text, setText] = useState(() => startingText(editor));
  const [error, setError] = useState<string | undefined>();
  const field = useRef<HTMLTextAreaElement>(null);
  const toast = useStudentToast();
  const keep = () => {
    if (text.trim() === "") return setError(t.empty);
    if (stash.length >= MAX_STASH) return setError(leftHr.stash.full);
    if (text.trim().length > MAX_STASH_TEXT) return setError(leftHr.stash.tooLong);
    if (!setStash(stashAdd(stash, text.trim(), newId(), new Date().toISOString()))) return setError(t.notKept);
    toast(t.kept);
    onClose();
  };
  return (
    <OglModal title={t.title} onClose={onClose} initialFocus={field} error={error}>
      <OglField name={t.text}>
        <textarea ref={field} rows={4} value={text} onChange={(e) => { setText(e.currentTarget.value); setError(undefined); }} />
      </OglField>
      <OglFoot>
        <OglButton kind="quiet" onClick={onClose}>{t.cancel}</OglButton>
        <OglButton kind="primary" onClick={keep}><OglIcon name="Check" />{t.confirm}</OglButton>
      </OglFoot>
    </OglModal>
  );
}
