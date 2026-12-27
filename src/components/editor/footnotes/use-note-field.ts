import { useState, type ClipboardEvent, type FormEvent } from "react";

import { FieldText } from "@/editor";

/**
 * ED-POB-11: the field a note is written in, watched for where its text comes from. `events` go on the textarea,
 * `whole()` is read when the note is saved, and `restart` when the field opens again with another text.
 */
export function useNoteField(initial = "") {
  const [field, setField] = useState(() => new FieldText(initial));
  return {
    events: {
      onPaste: (event: ClipboardEvent<HTMLTextAreaElement>) => {
        const { selectionStart, selectionEnd } = event.currentTarget;
        field.paste(event.nativeEvent, selectionStart, selectionEnd);
      },
      // `input` and not `change`: React says nothing of a paste that leaves the text the same.
      onInput: (event: FormEvent<HTMLTextAreaElement>) => field.input(event.currentTarget.value, event.nativeEvent as InputEvent),
    },
    whole: () => field.whole(),
    restart: (text: string) => setField(new FieldText(text)),
  };
}
export type NoteFieldEvents = ReturnType<typeof useNoteField>["events"];
