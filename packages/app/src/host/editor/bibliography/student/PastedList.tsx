import { Button, Checkbox } from "@ductura/ui";
import { closeHistory } from "@tiptap/pm/history";
import { canLink, planLink, type Candidate } from "./link-candidate";
import { TextSelection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/core";
import { useEffect, useRef, useState } from "react";
import { MAX_DOCUMENT_SOURCES } from "@/domain/document/schema";
import { previewList, type ListRow } from "./pasted-list";
import { literatureIoHr } from "../import/messages.hr";
import { bibliographyStudentHr as t } from "./messages.hr";
import styles from "./StudentBibliography.module.css";

type Candidates = { doc: Editor["state"]["doc"]; hits: Candidate[] };
type Review = { doc: Editor["state"]["doc"]; rows: ListRow[] };

export function PastedList({ editor, text, limit }: { editor: Editor; text: string; limit: number }) {
  const [review, setReview] = useState<Review | null>(null);
  const [candidates, setCandidates] = useState<Candidates | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const notice = useRef<HTMLParagraphElement>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    setReview(null);
    setCandidates(null);
    setMessage("");
  }, [text]);

  function check() {
    if (editor.isDestroyed || !editor.isEditable) return;
    setCandidates(null);
    if (text.length > limit) return setMessage(t.importTooLarge);
    const doc = editor.state.doc;
    if (!Array.isArray(doc.attrs.sources)) return setMessage(t.importUnavailable);
    const rows = previewList(text, doc.attrs.sources, doc, () => crypto.randomUUID());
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
    const doc = editor.state.doc;
    // A temporary editing lock may silently filter the transaction. Keep the
    // checked rows for retry and never suggest citations for missing sources.
    const applied = new Set((doc.attrs.sources as { id: string }[]).map((source) => source.id));
    if (!add.every((source) => applied.has(String(source.id)))) return setMessage(t.listRejected);
    if (doc.content.eq(review.doc.content)) {
      const hits = review.rows.flatMap((row, i) => {
        if (!("source" in row) || !selected.includes(i)) return [];
        // Two entries of one author and year cannot be told apart by name; their numbers still can.
        return [...(row.ambiguous ? [] : row.positions), ...row.numbered].map((range) => ({ ...range, sourceId: String(row.source.id), title: String(row.source.title) }));
      });
      if (hits.length) setCandidates({ doc, hits: hits.sort((a, b) => a.from - b.from) });
    }
    setReview(null);
    setMessage(t.listAdded(add.length));
  }

  return <div className={styles.fileSummary}>
    <Button tone="quiet" disabled={!text.trim()} onClick={check}>{t.checkList}</Button>
    {message && <p ref={notice} tabIndex={-1} role="status">{message}</p>}
    {candidates && <CandidatePreview editor={editor} candidates={candidates} onLinked={(next) => {
      setMessage(t.linked);
      notice.current?.focus();
      setCandidates(next.hits.length ? next : null);
    }} />}
    {review && <>
      <p>{t.listNote}</p>
      <ol>{review.rows.map((row, i) => <li key={i}>
        {"source" in row ? <Checkbox label={row.line} checked={selected.includes(i)}
          hint={t.listHint(row.source.type === "book", row.matches, row.ambiguous && row.positions.length > 0)}
          onChange={(e) => setSelected(e.currentTarget.checked ? [...selected, i] : selected.filter((item) => item !== i))} />
          : <>{row.line}<small>{t.listProblem[row.problem]}</small></>}
      </li>)}</ol>
      {review.rows.some(row => "source" in row && row.source.type === "article") && <p>{literatureIoHr.articleCheck}</p>}
      {selected.length > capacity && <p role="alert">{t.listCapacity(capacity)}</p>}
      <Button disabled={!selected.length || selected.length > capacity} onClick={confirm}>{t.addSelected(selected.length)}</Button>
    </>}
  </div>;
}

function CandidatePreview({ editor, candidates, onLinked }: {
  editor: Editor; candidates: Candidates; onLinked: (next: Candidates) => void;
}) {
  const result = useRef<HTMLParagraphElement>(null);
  const replace = useRef<HTMLButtonElement>(null);
  const [preview, setPreview] = useState("");
  useEffect(() => { if (preview) result.current?.focus(); }, [preview]);
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);
  const [stale, setStale] = useState(false);
  const { doc, hits } = candidates;
  const hit = hits[index]!;
  const { from, to, title } = hit;
  const block = doc.resolve(from);
  const before = doc.textBetween(Math.max(block.start(), from - 65), from, " ", "…");
  const after = doc.textBetween(to, Math.min(block.end(), to + 65), " ", "…");

  function current() {
    const valid = !editor.isDestroyed && editor.state.doc === doc;
    if (!valid) setStale(true);
    return valid;
  }

  function jump(dialog: HTMLDialogElement | null) {
    if (!current()) return;
    const selection = TextSelection.create(doc, from, to);
    editor.view.dispatch(editor.state.tr.setSelection(selection).scrollIntoView());
    dialog?.dispatchEvent(new Event("cancel", { cancelable: true }));
    editor.commands.focus(undefined, { scrollIntoView: false });
  }

  function link(confirm: boolean) {
    if (!current()) return;
    const plan = editor.isEditable && planLink(editor.state, hit);
    if (!plan || (confirm && preview !== plan.text)) {
      setPreview("");
      return setFailed(true);
    }
    setFailed(false);
    if (!confirm) return setPreview(plan.text);
    editor.view.dispatch(plan.tr);
    const applied = editor.state.doc;
    if (!applied.eq(plan.tr.doc)) {
      setPreview("");
      return setFailed(true);
    }
    editor.view.dispatch(closeHistory(editor.state.tr));
    setPreview("");
    setIndex(0);
    onLinked({ doc: applied, hits: hits.filter((item) => item !== hit).map((item) => ({
      ...item, from: plan.tr.mapping.map(item.from), to: plan.tr.mapping.map(item.to),
    })) });
  }

  if (stale) return <p role="status">{t.outdatedPossible}</p>;
  return <div className={styles.content}>
    <p>{t.reviewPossible}</p>
    <div aria-live="polite">
      <strong>{t.possibleCitation(index + 1, hits.length)}, {title}</strong>
      <p>{before}<mark>{doc.textBetween(from, to)}</mark>{after}</p>
    </div>
    {failed && <p role="alert">{t.linkUnavailable}</p>}
    {preview ? <>
      <p ref={result} tabIndex={-1} role="status" onKeyDown={(event) => {
        // The dialog wraps from a programmatically focused note back to its first control.
        if (event.key !== "Tab" || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        event.stopPropagation();
        replace.current?.focus();
      }}>{t.linkResult}<br /><strong>{preview}</strong></p>
      <Button ref={replace} onClick={() => link(true)}>{t.linkConfirm}</Button>
      <Button tone="quiet" onClick={() => setPreview("")}>{t.linkCancel}</Button>
    </> : <>
      {!editor.isDestroyed && editor.state.doc === doc && canLink(editor.state, hit)
        ? <Button tone="quiet" onClick={() => link(false)}>{t.inspectLink}</Button>
        : <small>{t.jumpOnly}</small>}
      {hits.length > 1 && <Button tone="quiet" onClick={() => {
        setFailed(false);
        if (current()) setIndex((index + 1) % hits.length);
      }}>{t.nextPossible}</Button>}
      <Button onClick={(event) => jump(event.currentTarget.closest("dialog"))}>{t.showPossible}</Button>
    </>}
  </div>;
}
