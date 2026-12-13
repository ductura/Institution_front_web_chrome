"use client";

// WEB-TEMPO-PISANJA: one line of the pace at the foot of the right panel, over the words of the open text.
import { useEffect, useState } from "react";
import type { useLocalEditor } from "@/components/editor/LocalDocument";

import { readReviewDoc } from "../../../../../../src/components/editor/review/model";
import { totalWords } from "../writing-session/session-model";
import { paceView } from "./model";
import { usePaceRead } from "./WritingPaceCard";

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;

function useLiveWords(editor: Editor | null | undefined, needed: boolean): number | null {
  const read = () => (editor && !editor.isDestroyed ? totalWords(readReviewDoc(editor.state.doc)) : null);
  const [words, setWords] = useState<number | null>(null);
  useEffect(() => {
    if (!needed) return;
    setWords(read);
    if (!editor || editor.isDestroyed) return;
    // Counted after a pause in the typing, not on every key (the whole text is read to count it).
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => { clearTimeout(timer); timer = setTimeout(() => setWords(read), 600); };
    editor.on("update", update);
    return () => { clearTimeout(timer); editor.off("update", update); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, needed]);
  return words;
}

export function WritingPaceLine({ editor, assignmentId, here }: { editor: Editor | null | undefined; assignmentId: string; here: string }) {
  const { read } = usePaceRead(assignmentId, here);
  const words = useLiveWords(editor, read?.kind === "ok" && read.body.scope.wordMin !== null);
  if (read === null || read.kind !== "ok") return null; // the card in the instructions says why
  const view = paceView(read.body, words);
  return view.line === "" ? null : <p data-testid="pace-footer" data-pace-state={view.state} role="status" style={{ margin: 0 }}>{view.line}</p>;
}
