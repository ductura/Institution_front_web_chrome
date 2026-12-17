"use client";

// ED-OGL-7: the sample's "Duljina rečenica" (tools.js `shape`): the selection, or else the paragraph at the cursor, as a
// bar for every sentence with its word count. It only reads; nothing here edits the document.
import { useState } from "react";
import { Button, Dialog } from "@ductura/ui";

import { useDialogRequest } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { useLocalEditorIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { INFO, Glyph } from "../dialogs-b/Glyph";
import dialogStyles from "../dialogs-b/DialogsB.module.css";
import { oglAlatiHr } from "./messages.hr";
import styles from "./ogl-alati.module.css";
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
  return (
    <Dialog open={text !== null} sheet title={t.title} onClose={() => setText(null)}
      actions={<Button tone="primary" onClick={() => setText(null)}>{t.close}</Button>}>
      {stats.sentences.length === 0 ? <p className={dialogStyles.note}>{t.empty}</p> : (
        <>
          <div className={dialogStyles.box}>
            <strong>{t.source}</strong>
            <span>{`${sentenceCountLabel(stats.sentences.length)}, ${wordCountLabel(stats.totalWords)}`}</span>
          </div>
          {stats.sentences.map((s, i) => (
            <div key={i} className={styles.sentence}>
              <div className={styles.sentenceHead}><i className={styles.meter}><i style={{ width: `${s.width}%` }} /></i><b>{s.words}</b></div>
              <p>{s.text}</p>
            </div>
          ))}
          <p className={dialogStyles.note}><Glyph d={INFO} />{t.note}</p>
        </>
      )}
    </Dialog>
  );
}
