"use client";

/**
 * The Pregled card of the right panel (WEB-1102, E§3.5 review2): findings of
 * the text checks for the whole work or one chapter, a jump to the finding,
 * "nije greška" with a way back, and "Sažetak rada na jednoj stranici". The
 * findings and the summary are made again from the document every time it
 * changes. Advice stays advice (a "Savjet" row); nothing here edits the work.
 * The server gives only the enabled check ids (`enabledCheckIds`); `null`
 * means none were read, and every check of this build runs.
 */

import { useEffect, useMemo, useState } from "react";
import { Button, Dialog } from "@ductura/ui";
import type { Editor } from "@tiptap/react";
import { blockPosition } from "@/editor";

import { withAdvice, type Finding } from "./checks";
import { FindingList } from "./FindingList";
import { OglNote, oglStyles } from "@/components/editor/ogl-dialog/parts";
import { digestOf } from "./digest";
import { ignore, kindCounts, kindsOff, readIgnored, restore, splitIgnored, toggleKind, writeIgnored } from "./ignored";
import { reviewMessagesHr as t } from "./messages.hr";
import { findingRange } from "./model";
import { inScope, validScope, WHOLE_WORK, type Scope } from "./scope";
import { useCheckResult } from "./use-checks";
import { useReviewDoc } from "./use-review-doc";
import { ACTION_GO, ACTION_IGNORE, digestText, detailOf, scopeLine, summaryLine, type DigestExtras } from "./view";

export type ReviewPanelProps = DigestExtras & {
  editor: Editor | null;
  /** The work; the "nije greška" marks are kept per work in this browser. */
  documentId: string;
  /** Check ids the institution enabled; null when none were read. */
  enabledCheckIds: readonly string[] | null;
  /** The config is still being read. */
  loading?: boolean;
  /** Called before the cursor goes to a finding: a modal window the list stands in keeps the page inert until it closes. */
  beforeJump?: () => void;
};

const storage = (): Storage | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };

/** Puts the cursor in the block of the finding, found by its id now (not the position it was drawn with). */
export function jumpTo(editor: Editor, finding: Finding): boolean {
  if (editor.isDestroyed) return false;
  const pos = finding.blockId ? blockPosition(editor.state.doc, finding.blockId) : finding.pos < editor.state.doc.content.size ? finding.pos : null;
  if (pos === null) return false;
  const block = editor.state.doc.nodeAt(pos);
  if (!block) return false;
  // The focus comes first: ProseMirror scrolls only to a selection the page holds inside the editor.
  editor.view.focus();
  // A table or an image holds no text position of its own: the block itself is chosen, as a click on it does.
  if (block.isAtom) editor.chain().setNodeSelection(pos).scrollIntoView().run();
  else editor.chain().setTextSelection(findingRange(block, pos, finding) ?? pos + 1).scrollIntoView().run();
  return true;
}

export function ReviewPanel(props: ReviewPanelProps) {
  const { editor, documentId } = props;
  if (!editor || editor.isDestroyed) return null;
  return <WorkReview key={JSON.stringify([editor.instanceId, documentId])} {...props} editor={editor} />;
}

function WorkReview({ editor, documentId, enabledCheckIds, loading = false, question, wordRange, beforeJump }: ReviewPanelProps & { editor: Editor }) {
  const { doc, model: latest, typing } = useReviewDoc(editor);
  // PERF-12B: made in the checks worker; until its first answer the card shows no findings yet.
  // WEB-LEKTA-SAVJETI: Pregled adds Lekta's advice to the server's list (always on until LEKTA-SAVJETI-POPIS-SRV).
  const checkIds = useMemo(() => withAdvice(enabledCheckIds), [enabledCheckIds]);
  const answer = useCheckResult(latest, checkIds, wordRange, "pregled", typing);
  const model = answer?.model ?? latest;
  const all = answer?.findings ?? [];
  const busy = typing || answer?.model !== latest;
  const ready = () => !busy && !editor.isDestroyed && editor.state.doc === doc;
  const [scope, setScope] = useState<Scope>(WHOLE_WORK);
  const [marked, setMarked] = useState<string[]>([]);
  const [digestOpen, setDigestOpen] = useState(false);
  const [copyNote, setCopyNote] = useState<string | null>(null);
  const [kindNote, setKindNote] = useState<string | null>(null);
  useEffect(() => { setMarked(readIgnored(storage(), documentId)); setKindNote(null); }, [documentId]);
  useEffect(() => { setCopyNote(null); }, [doc]);

  const current = validScope(model, scope);
  const { open, ignored } = splitIgnored(all, marked);
  const shown = open.filter((finding) => inScope(model, current, finding));
  const shownIgnored = ignored.filter((finding) => inScope(model, current, finding));
  const mark = (next: string[]) => { setMarked(next); writeIgnored(storage(), documentId, next); };
  const kinds = kindCounts(shown);
  const off = kindsOff(marked);
  const flipKind = (kind: Finding["kind"]) => {
    const next = toggleKind(marked, kind);
    mark(next);
    setKindNote(kindsOff(next).includes(kind) ? t.kindOffDone : t.kindOnDone);
  };
  const digest = digestOf(model, open);
  const extras: DigestExtras = { question, wordRange };
  const copy = async () => {
    if (!ready()) return;
    try { await navigator.clipboard.writeText(digestText(digest, extras)); setCopyNote(t.digest.copied); }
    catch { setCopyNote(t.digest.copyFailed); }
  };

  return (
    <section aria-label={t.title} aria-busy={busy} inert={busy}>
      {loading && <p role="status">{t.loading}</p>}
      {!loading && enabledCheckIds === null && <p role="status">{t.configUnavailable}</p>}
      {!loading && enabledCheckIds !== null && enabledCheckIds.length === 0 && <p role="status">{t.noChecks}</p>}
      <label className={oglStyles.field}>
        <span>{t.scopeLabel}</span>
        <select value={current.kind === "all" ? "" : current.id}
          onChange={(event) => setScope(event.target.value === "" ? WHOLE_WORK : { kind: "chapter", id: event.target.value })}>
          <option value="">{t.scopeAll}</option>
          {model.chapters.filter((c) => c.id !== null).map((c) => (
            <option key={c.id} value={c.id as string}>{t.scopeChapter.replace("{number}", c.number).replace("{title}", c.title)}</option>
          ))}
        </select>
      </label>
      <p><b role="status">{summaryLine(shown.length, current.kind === "chapter")}</b></p>
      <OglNote>{t.intro}</OglNote>
      <FindingList findings={shown}
        onAction={({ findingId, actionId }) => {
          if (!ready()) return;
          const finding = shown.find((item) => item.id === findingId);
          if (!finding) return;
          if (actionId === ACTION_GO) { beforeJump?.(); if (ready()) jumpTo(editor, finding); }
          if (actionId === ACTION_IGNORE) mark(ignore(marked, finding.key));
        }} />
      <OglNote data-review-waiting="">{t.waiting}</OglNote>
      {/* ED-CIJELI D62 (review2.js "U komentar"): turning a finding into a comment needs the comments write route
          with a place and a kind, which this panel does not have; shown disabled with the reason. */}
      {shown.length > 0 && <p><button type="button" className={oglStyles.quiet} disabled title={t.toCommentWaiting}>{t.toComment}</button> <span>{t.toCommentWaiting}</span></p>}
      {shownIgnored.length > 0 && (
        <details>
          <summary>{t.ignoredTitle.replace("{n}", String(shownIgnored.length))}</summary>
          <ul>
            {shownIgnored.map((finding) => (
              <li key={finding.id}>
                {finding.excerpt} — {detailOf(finding)}{" "}
                <button type="button" className={oglStyles.quiet} onClick={() => mark(restore(marked, finding.key))}>{t.restore}</button>
              </li>
            ))}
          </ul>
          <button type="button" className={oglStyles.quiet} onClick={() => mark(marked.filter((key) => !shownIgnored.some((finding) => finding.key === key)))}>{t.restoreAll}</button>
        </details>
      )}
      {kinds.length > 0 && (
        <details data-review-kinds="">
          <summary>{t.kindsTitle}</summary>
          <ul>
            {kinds.map(({ kind, n }) => (
              <li key={kind}>
                {t.kindRow.replace("{kind}", t.kind[kind]).replace("{n}", String(n))}{" "}
                <button type="button" className={oglStyles.quiet} aria-label={t.kindOffLabel.replace("{kind}", t.kind[kind])} onClick={() => flipKind(kind)}>{t.kindOff}</button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {off.length > 0 && (
        <p data-review-kinds-off="">
          {t.kindsOff}{" "}
          {off.map((kind) => (
            <button type="button" key={kind} className={oglStyles.quiet} aria-label={t.kindOnLabel.replace("{kind}", t.kind[kind])} onClick={() => flipKind(kind)}>{t.kind[kind]}</button>
          ))}
        </p>
      )}
      {kindNote && <p role="status">{kindNote}</p>}
      <button type="button" className={oglStyles.quiet} onClick={() => { if (ready()) setDigestOpen(true); }} aria-haspopup="dialog">{t.digestOpen}</button>
      <Dialog sheet open={digestOpen} title={t.digest.title} onClose={() => { setDigestOpen(false); setCopyNote(null); }}
        actions={<><Button tone="quiet" disabled={busy} onClick={copy}>{t.digest.copy}</Button></>}>
        <h3>{digest.title ?? t.digest.untitled}</h3>
        <dl>
          <dt>{t.digest.question}</dt><dd>{question?.trim() || t.digest.questionNone}</dd>
          <dt>{t.digest.scope}</dt><dd>{scopeLine(digest.words, wordRange)}</dd>
          <dt>{t.digest.hypotheses}</dt><dd>{digest.hypotheses.length === 0 ? t.digest.hypothesesNone : digest.hypotheses.join(", ")}</dd>
          <dt>{t.digest.conclusion}</dt><dd>{digest.conclusion ?? t.digest.conclusionNone}</dd>
          <dt>{t.digest.findings}</dt>
          <dd>{digest.open === 0 ? t.digest.findingsNone : t.digest.findingsLine.replace("{n}", String(digest.open)).replace("{required}", String(digest.openRequired))}</dd>
        </dl>
        <h4>{t.digest.structure}</h4>
        {digest.rows.length === 0 ? <p>{t.digest.structureNone}</p> : (
          <table>
            <thead><tr><th scope="col">{t.digest.chapter}</th><th scope="col">{t.digest.words}</th><th scope="col">{t.digest.citations}</th></tr></thead>
            <tbody>{digest.rows.map((row) => <tr key={row.number}><td>{row.number} {row.title}</td><td>{row.words}</td><td>{row.citations}</td></tr>)}</tbody>
          </table>
        )}
        <p>{t.digest.note}</p>
        {copyNote && <p role="status">{copyNote}</p>}
      </Dialog>
    </section>
  );
}
