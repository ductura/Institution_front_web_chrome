"use client";

import { useRef } from "react";
import { type Editor } from "@tiptap/react";
import { Button, Checkbox, Dialog, Select } from "@ductura/ui";

import type { FindScope } from "../find/find-scope";
import { snippet } from "./find-replace-model";
import { findReplaceHr } from "./messages.hr";
import { useFindReplace } from "./use-find-replace";
import styles from "./FindReplaceDialog.module.css";

const t = findReplaceHr.dialog;
/** The hit list shows this many; the count above it is the whole number. */
export const SHOWN_HITS = 50;

/**
 * ED-OGL-7: "Traži i zamijeni" as the sample's dialog (tools.js `showBook`): the query and the replacement, a list of
 * hits with a line of text around each, "Zamijeni" on every row and a click that jumps to the hit. The search is the
 * one of the find row (`useFindReplace`), so it also has "Zamijeni sve", the scope and the rule for source quotes.
 * "Cijela riječ" is the core's `wholeWord`.
 */
export function FindReplaceDialog({ editor, open, onClose }: { editor: Editor; open: boolean; onClose: () => void }) {
  return open ? <Body editor={editor} onClose={onClose} /> : null;
}

function Body({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const find = useFindReplace(editor);
  const queryField = useRef<HTMLInputElement>(null);
  const matches = find.result?.matches ?? [];
  const jump = (index: number) => {
    find.show(index);
    onClose();
    editor.view.focus();
  };
  return (
    <Dialog open sheet wide title={t.title} onClose={onClose} initialFocus={queryField}
      actions={<>
        <Button tone="quiet" disabled={!find.canReplace} onClick={find.replaceAll}>{t.replaceAll}</Button>
        <Button tone="primary" onClick={onClose}>{t.close}</Button>
      </>}>
      <div data-find-replace="">
        <label className={styles.field}>
          <span>{t.query}</span>
          <input ref={queryField} type="search" value={find.query} placeholder={t.queryPlaceholder} autoComplete="off" spellCheck={false}
            onChange={(e) => find.setQuery(e.target.value)} />
        </label>
        <label className={styles.field}>
          <span>{t.replacement}</span>
          <input type="text" value={find.replacement} autoComplete="off" spellCheck={false} disabled={!find.editable}
            onChange={(e) => find.setReplacement(e.target.value)} />
        </label>
        <div className={styles.options}>
          <Select label={t.scopeLabel} value={find.scope}
            options={(["all", "chap", "quote"] as const).map((value) => ({ value, label: t.scope[value] }))}
            onChange={(e) => find.setScope(e.currentTarget.value as FindScope)} />
          <Checkbox label={t.matchCase} checked={find.matchCase} onChange={() => find.setMatchCase(!find.matchCase)} />
          <Checkbox label={t.wholeWord} checked={find.wholeWord} onChange={() => find.setWholeWord(!find.wholeWord)} />
        </div>
        <h3 className={styles.count} role="status" aria-live="polite">
          {find.query === "" ? t.hint : find.total === 0 ? t.none : t.found(find.total)}
        </h3>
        <p className={styles.message} role="status" aria-live="polite">{find.message}</p>
        <ul className={styles.hits} aria-label={t.hitsLabel}>
          {matches.slice(0, SHOWN_HITS).map((match, index) => (
            <li key={`${match.from}:${match.to}:${match.field?.cell?.join(",") ?? ""}:${match.field?.from ?? ""}`}>
              <button type="button" className={styles.hit} onClick={() => jump(index)}>{snippet(find.doc, match) || t.inNote}</button>
              <Button tone="quiet" disabled={!find.canReplace} aria-label={t.replaceHit(index + 1)} onClick={() => find.replaceAt(index)}>{t.replace}</Button>
            </li>
          ))}
        </ul>
        {matches.length > SHOWN_HITS ? <p className={styles.more}>{t.more(SHOWN_HITS, matches.length)}</p> : null}
      </div>
    </Dialog>
  );
}
