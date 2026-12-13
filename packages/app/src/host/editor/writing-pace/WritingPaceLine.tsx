"use client";

// WEB-TEMPO-PISANJA: one line of the pace at the foot of the right panel, over the words of the open text.
import { useLocalWordsIfAny } from "@/components/editor/LocalDocument";

import { paceView } from "./model";
import { usePaceRead } from "./WritingPaceCard";

/**
 * The words come from the editor's own counter (the status bar's, schema-aware: ordered items and boxes
 * count), so the pace and the editor agree; it is already settled by the saver, not run on every key.
 */
export function WritingPaceLine({ assignmentId, here }: { assignmentId: string; here: string }) {
  const { read } = usePaceRead(assignmentId, here);
  const words = useLocalWordsIfAny();
  if (read === null || read.kind !== "ok") return null; // the card in the instructions says why
  const view = paceView(read.body, words);
  return view.line === "" ? null : <p data-testid="pace-footer" data-pace-state={view.state} role="status" style={{ margin: 0 }}>{view.line}</p>;
}
