// ED-POB-169: the mentor's Word comments as tasks in the comments panel. Plain text, no author, this student only.
import type { Editor } from "@tiptap/core";
import { useEffect, useState } from "react";

import { keepFocusRef } from "../keep-focus";
import styles from "./comments.module.css";
import { wordCommentsHr as t } from "./word-comments.messages.hr";
import { WORD_COMMENTS_CHANGED, presentWordImports, readWordComments, setWordCommentDone, wordCommentRange, type WordComment } from "./word-comments-store";

export function WordComments({ editor, documentId }: { editor: Editor; documentId: string }) {
  const [, setRevision] = useState(0);
  const [lost, setLost] = useState("");
  const [unsaved, setUnsaved] = useState("");
  useEffect(() => {
    const changed = () => setRevision((revision) => revision + 1);
    window.addEventListener(WORD_COMMENTS_CHANGED, changed);
    editor.on?.("update", changed);
    return () => {
      window.removeEventListener(WORD_COMMENTS_CHANGED, changed);
      editor.off?.("update", changed);
    };
  }, [editor]);
  const imports = presentWordImports(editor.state.doc, readWordComments(documentId));
  if (imports.length === 0) return null;
  const comments = imports.flatMap((item) => item.comments);
  const unread = imports.flatMap((item) => item.unread);

  const jump = (comment: WordComment) => {
    const range = editor.isDestroyed ? null : wordCommentRange(editor.state.doc, comment);
    setLost(range ? "" : comment.id);
    if (!range) return;
    editor.chain().setTextSelection(range).scrollIntoView().run();
    editor.view.focus();
  };

  return (
    <section ref={keepFocusRef} aria-label={t.title}>
      <h3 className={styles.ptitle}>{t.title}</h3>
      {comments.length > 0 && <p className={styles.muted}>{t.open(comments.filter((comment) => !comment.done).length, comments.length)}</p>}
      <ul className={styles.list}>
        {comments.map((comment) => (
          <li key={comment.id} className={styles.card}>
            {comment.quote && <p className={styles.quote}>{comment.quote}</p>}
            <p className={styles.body}>{comment.text}</p>
            {comment.shortened && <p className={styles.muted}>{t.shortened}</p>}
            {lost === comment.id && <p role="status" className={styles.muted}>{t.lost}</p>}
            {unsaved === comment.id && <p role="status" className={styles.muted}>{t.unsaved}</p>}
            <div className={styles.actions}>
              <label><input type="checkbox" checked={comment.done} onChange={(event) => setUnsaved(setWordCommentDone(documentId, comment.id, event.target.checked) ? "" : comment.id)} /> {t.done}</label>
              {(comment.nodeId || comment.quote) && <button type="button" className={styles.retry} onClick={() => jump(comment)}>{t.jump}</button>}
            </div>
          </li>
        ))}
      </ul>
      {unread.map(({ reason, count }, index) => <p key={index} className={styles.muted}>{t.unread[reason](count)}</p>)}
    </section>
  );
}
