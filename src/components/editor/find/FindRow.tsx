"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { type Editor } from "@tiptap/react";
import { findStatus } from "@ductura/ui";

import { useEscLayer } from "../esc-layers";
import { useFindReplace } from "../find-replace/use-find-replace";
import { findRowHr as t } from "./messages.hr";
import styles from "./FindRow.module.css";
import type { FindScope } from "./find-scope";

/**
 * The find bar as the prototype draws it (`#find`, INVENTAR-editor §1.4): one
 * row with the query, the replacement, the scope (whole work, this chapter,
 * only in quotes), "Dalje", "Zamijeni", "Sve", the message and "✕". The search
 * and its rules are `useFindReplace`, shared with the dialog
 * (`FindReplaceDialog`): no replacing in a source quote, one undo for "Sve", a
 * locked work is searched but not changed. Enter = next, Shift+Enter =
 * previous, Esc closes.
 */
export function FindRow({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const find = useFindReplace(editor);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.select(), []);
  // Also from the text, while the row stays open beside the writing; closing it brings the focus back to the text itself.
  useEscLayer(true, onClose, { background: true, returnTo: false });
  const { total, shown, message, canReplace, editable } = find;

  const status = findStatus(find.query, shown, total);
  const hits = status.kind === "hit" ? t.count(status.position, status.total) : status.kind === "none" ? t.none : "";
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (event.key === "Enter" && event.target === input.current) {
      event.preventDefault();
      find.step(event.shiftKey ? -1 : 1);
    }
  };

  return (
    <div className={styles.find} role="search" aria-label={t.search} onKeyDown={onKeyDown}>
      <input ref={input} type="search" className={styles.in} value={find.query} placeholder={t.search} aria-label={t.search}
        autoComplete="off" spellCheck={false} onChange={(e) => find.setQuery(e.target.value)} />
      <input type="text" className={styles.in} value={find.replacement} placeholder={t.replacement} aria-label={t.replacementLabel}
        autoComplete="off" spellCheck={false} disabled={!editable} onChange={(e) => find.setReplacement(e.target.value)} />
      <select className={styles.sel} value={find.scope} aria-label={t.scopeLabel}
        onChange={(e) => find.setScope(e.target.value as FindScope)}>
        <option value="all">{t.scope.all}</option>
        <option value="chap">{t.scope.chap}</option>
        <option value="quote">{t.scope.quote}</option>
      </select>
      <button type="button" className={styles.btn} aria-label={t.nextLabel} title={t.nextLabel} disabled={total === 0} onClick={() => find.step(1)}>{t.next}</button>
      <button type="button" className={styles.btn} disabled={!canReplace} onClick={find.replaceShown}>{t.replace}</button>
      <button type="button" className={styles.btn} aria-label={t.allLabel} title={t.allLabel} disabled={!canReplace} onClick={find.replaceAll}>{t.all}</button>
      <button type="button" className={styles.case} aria-pressed={find.matchCase} aria-label={t.matchCaseLabel} title={t.matchCaseLabel}
        onClick={() => find.setMatchCase(!find.matchCase)}>{t.matchCase}</button>
      <span className={styles.msg} role="status" aria-live="polite" aria-atomic="true"><span key={find.said}>{message || hits}</span></span>
      <span className={styles.grow} />
      <button type="button" className={styles.x} aria-label={t.closeLabel} title={t.closeLabel} onClick={onClose}>{t.close}</button>
    </div>
  );
}
