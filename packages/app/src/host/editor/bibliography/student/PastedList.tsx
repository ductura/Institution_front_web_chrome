import { Button, Checkbox } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useEffect, useState } from "react";
import { MAX_DOCUMENT_SOURCES } from "@/domain/document/schema";
import { previewList, type ListRow } from "./pasted-list";
import { bibliographyStudentHr as t } from "./messages.hr";
import styles from "./StudentBibliography.module.css";

type Review = { doc: Editor["state"]["doc"]; rows: ListRow[] };

export function PastedList({ editor, text, limit }: { editor: Editor; text: string; limit: number }) {
  const [review, setReview] = useState<Review | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [message, setMessage] = useState("");
  useEffect(() => {
    setReview(null);
    setMessage("");
  }, [text]);

  function check() {
    if (editor.isDestroyed || !editor.isEditable) return;
    if (text.length > limit) return setMessage(t.importTooLarge);
    const doc = editor.state.doc;
    if (!Array.isArray(doc.attrs.sources)) return setMessage(t.importUnavailable);
    const work = doc.textBetween(0, doc.content.size, "\n", "\uFFFC");
    const rows = previewList(text, doc.attrs.sources, work, () => crypto.randomUUID());
    setReview(rows && { doc, rows });
    setSelected([]);
    setMessage(rows ? "" : t.listLimit);
  }

  const capacity = review ? MAX_DOCUMENT_SOURCES - review.doc.attrs.sources.length : 0;
  function confirm() {
    if (!review || editor.isDestroyed || !editor.isEditable || !selected.length || selected.length > capacity) return;
    // Do not apply a preview based on older sources or older citation candidates.
    if (editor.state.doc !== review.doc) {
      setReview(null);
      return setMessage(t.listStale);
    }
    const add = review.rows.flatMap((row, i) => "source" in row && selected.includes(i) ? [row.source] : []);
    const sources = [...review.doc.attrs.sources, ...add];
    editor.view.dispatch(editor.state.tr.setDocAttribute("sources", sources));
    setReview(null);
    setMessage(t.listAdded(add.length));
  }

  return <div className={styles.fileSummary}>
    <Button tone="quiet" disabled={!text.trim()} onClick={check}>{t.checkList}</Button>
    {message && <p role="status">{message}</p>}
    {review && <>
      <p>{t.listNote}</p>
      <ol>{review.rows.map((row, i) => <li key={i}>
        {"source" in row ? <Checkbox label={row.line} checked={selected.includes(i)}
          hint={t.listHint(row.source.type === "book", row.matches, row.ambiguous)}
          onChange={(e) => setSelected(e.currentTarget.checked ? [...selected, i] : selected.filter((item) => item !== i))} />
          : <>{row.line}<small>{t.listProblem[row.problem]}</small></>}
      </li>)}</ol>
      {selected.length > capacity && <p role="alert">{t.listCapacity(capacity)}</p>}
      <Button disabled={!selected.length || selected.length > capacity} onClick={confirm}>{t.addSelected(selected.length)}</Button>
    </>}
  </div>;
}
