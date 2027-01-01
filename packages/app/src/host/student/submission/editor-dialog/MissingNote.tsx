"use client";

// GR-107: an unfinished work can always be submitted; here the student may say what is missing and why. It is the
// note of step 3 (student.submission-notes.post), so the teacher reads it with the student's other notes, and it is
// shown as added only on the server's note. The typed text lives in the dialog's owner: going to a place in the text
// or on to "Potvrda" does not lose it.
import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";

import type { SubmissionNote } from "../../../../../../../src/client/submission.ts";
import { oglStyles as og } from "../../../../../../../src/components/editor/ogl-dialog/parts";
import { saveNote } from "../../../../../../../src/components/predaja/BeforeSubmit.tsx";
import NoteForm from "../summary/NoteForm";
import { NOTES } from "../summary/notes-port";
import { missingNoteText as t } from "./missing-note.hr";

export type MissingState = { readonly open: boolean; readonly draft: string; readonly added: readonly SubmissionNote[] };
export const NO_MISSING: MissingState = { open: false, draft: "", added: [] };

/** Text the student typed and did not add: said again before the work is sent. */
export const unsentMissing = (state: MissingState): boolean => state.draft.trim() !== "";

export type MissingNoteProps = {
  readonly assignmentId: string;
  readonly online: boolean;
  readonly state: MissingState;
  readonly onState: Dispatch<SetStateAction<MissingState>>;
};

export default function MissingNote({ assignmentId, online, state, onState }: MissingNoteProps) {
  const opener = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(state.open);
  // The closed form gives the focus back to the button that opened it.
  useEffect(() => {
    if (wasOpen.current && !state.open) opener.current?.focus();
    wasOpen.current = state.open;
  }, [state.open]);
  return (
    <section aria-labelledby="sb-missing-h" data-missing-note>
      <h3 id="sb-missing-h" className={og.group}>{t.title}</h3>
      {state.added.length > 0 && (
        <>
          <p className="note" role="status">{t.added}</p>
          <ul>{state.added.map((note) => <li key={note.id}>{note.text}</li>)}</ul>
        </>
      )}
      {state.open
        ? (
          <NoteForm online={online} label={t.label} hint={t.hint} seenBy={t.seenBy} draft={state.draft}
            onDraft={(draft) => onState((now) => ({ ...now, draft }))}
            onAdd={(text) => saveNote(NOTES, assignmentId, text)}
            // Text typed after the note was sent (the form was left and opened again) is another note, so it stays.
            onAdded={(note) => onState((now) => now.draft.trim() === note.text
              ? { open: false, draft: "", added: [...now.added, note] } : { ...now, added: [...now.added, note] })}
            onCancel={() => onState((now) => ({ ...now, open: false, draft: "" }))} />
        )
        : <button ref={opener} type="button" className={og.soft} onClick={() => onState((now) => ({ ...now, open: true }))}>
          {state.added.length > 0 ? t.again : t.open}</button>}
    </section>
  );
}
