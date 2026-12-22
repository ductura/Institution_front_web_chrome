"use client";

// ED-OGL-7: the sample's "Duljina rečenica" (tools.js `shape`): the selection, or else the paragraph at the cursor, as a
// bar for every sentence with its word count. It only reads; nothing here edits the document.
import { useState } from "react";

import { OglModal, OglNote, oglStyles } from "@/components/editor/ogl-modal/OglModal";
import { useDialogRequest } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { useLocalEditorIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { OglLead } from "../ogl-naredbe-b/OglRow";
import { oglAlatiHr } from "./messages.hr";
import { sentenceCountLabel, sentenceStats, wordCountLabel } from "./sentence-length";

const t = oglAlatiHr.sentence;

export function SentenceLengthDialog() {
  const [text, setText] = useState<string | null>(null);
  const editor = useLocalEditorIfAny();
  useDialogRequest("shape", () => {
    if (!editor || editor.isDestroyed) return;
    const { from, to, empty, $from } = editor.state.selection;
    setText(empty ? $from.parent.textContent : editor.state.doc.textBetween(from, to, " "));
  }, !!editor);
  const stats = sentenceStats(text ?? "");
  if (text === null) return null;
  return (
    <OglModal title={t.title} onClose={() => setText(null)}>
      {stats.sentences.length === 0 ? <OglNote>{t.empty}</OglNote> : (
        <>
          <OglLead title={t.source}>{`${sentenceCountLabel(stats.sentences.length)}, ${wordCountLabel(stats.totalWords)}`}</OglLead>
          {stats.sentences.map((s, i) => (
            <div key={i} className={oglStyles.sentence}>
              <div className={oglStyles.flex}><i className={oglStyles.meter}><i style={{ width: `${s.width}%` }} /></i><b>{s.words}</b></div>
              <p>{s.text}</p>
            </div>
          ))}
          <OglNote>{t.note}</OglNote>
        </>
      )}
    </OglModal>
  );
}
