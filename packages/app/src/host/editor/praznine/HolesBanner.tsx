"use client";

// ED-CIJELI (decision 16): the student's holes banner, counted from the open document. Quiet, hidden when there is
// nothing to resolve or the work cannot be edited; "Idi na prvo" moves the cursor to the first hole.
import { useEffect, useState } from "react";
import { Button } from "@ductura/ui";

import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";

import { trailingDebounce } from "../trailing-debounce";
import { holePositions, placesWord } from "./holes";
import { holesHr as t } from "./messages.hr";

export function HolesBanner() {
  const editor = useLocalEditor();
  const [count, setCount] = useState(0);
  const [editable, setEditable] = useState(true);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const sync = () => { setCount(holePositions(editor.state.doc).length); setEditable(editor.isEditable); };
    // The holes are found over the whole document: after the first update they are counted once per pause.
    const settled = trailingDebounce(sync);
    sync();
    editor.on("update", settled.run);
    editor.on("create", sync);
    return () => { editor.off("update", settled.run); editor.off("create", sync); settled.cancel(); };
  }, [editor]);

  if (!editor || !editable || count === 0) return null;
  const jump = () => {
    if (editor.isDestroyed) return;
    const first = holePositions(editor.state.doc)[0];
    if (first === undefined) return;
    editor.chain().focus().setTextSelection({ from: first, to: first + 1 }).scrollIntoView().run();
  };
  return (
    <p role="status" aria-label={t.label} data-holes-banner="">
      {t.banner(count, placesWord(count))}{" "}
      <Button tone="quiet" onClick={jump}>{t.jump}</Button>
    </p>
  );
}
