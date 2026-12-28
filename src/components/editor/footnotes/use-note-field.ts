import { useCallback, useRef, useState, type ClipboardEvent, type FormEvent } from "react";

import { FieldText } from "@/editor";

/**
 * ED-POB-11: the field a note is written in, watched for where its text comes from. `events` go on the textarea,
 * `whole()` is read when the note is saved, and `restart` when the field opens again with another text.
 */
export function useNoteField(initial = "") {
  const [field, setField] = useState(() => new FieldText(initial));
  const element = useRef<HTMLTextAreaElement>(null);
  // React's own `onBeforeInput` is another event and does not name the input, so the browser's is listened to.
  const ref = useCallback((area: HTMLTextAreaElement | null) => {
    element.current = area;
    if (!area) return undefined;
    const before = (event: InputEvent) => field.before(event, area.selectionStart, area.selectionEnd);
    area.addEventListener("beforeinput", before);
    return () => { area.removeEventListener("beforeinput", before); element.current = null; };
  }, [field]);
  return {
    element,
    events: {
      ref,
      onPaste: (event: ClipboardEvent<HTMLTextAreaElement>) => field.paste(event.nativeEvent),
      // `input` and not `change`: React says nothing of a paste that leaves the text the same.
      onInput: (event: FormEvent<HTMLTextAreaElement>) => field.input(event.currentTarget.value, event.nativeEvent as InputEvent),
    },
    whole: () => field.whole(),
    restart: (text: string) => setField(new FieldText(text)),
  };
}
export type NoteFieldEvents = ReturnType<typeof useNoteField>["events"];
