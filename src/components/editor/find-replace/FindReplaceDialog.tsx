"use client";

import { useRef } from "react";
import { type Editor } from "@tiptap/react";

import { FIND_SCOPES, type FindScope } from "../find/find-scope";
import { OglButton, OglCheck, OglEmpty, OglEntry, OglField, OglFoot, OglModal, OglTitleRow, oglStyles } from "../ogl-modal/OglModal";
import { GoTo } from "./GoTo";
import { snippet } from "./find-replace-model";
import { findReplaceHr } from "./messages.hr";
import { useFindReplace } from "./use-find-replace";

const t = findReplaceHr.dialog;
/** The hit list shows this many; the count above it is the whole number. */
export const SHOWN_HITS = 50;

/**
 * ED-OGL-7: "Traži i zamijeni" as the sample's dialog (tools.js `showBook` and `doSearch`), same markup: the fields "Pronađi" and
 * "Zamijeni s", the title row "Pronađeno N" and one `.flex` row per hit with the entry (Search icon, the text around the hit)
 * and a quiet "Zamijeni" (Replace icon). A click on a hit closes the dialog and jumps to it. Ours, not in the sample: the scope,
 * "Razlikuj velika i mala slova", "Cijela riječ", the wildcards, "Zamijeni sve" and "Idi na" (ED-POB-134), all in the sample's own field, check and foot markup.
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
    <OglModal title={t.title} wide onClose={onClose} initialFocus={queryField}>
      <div data-find-replace="">
        <OglField name={t.query}>
          <input ref={queryField} type="search" value={find.query} placeholder={t.queryPlaceholder} autoComplete="off" spellCheck={false}
            onChange={(e) => find.setQuery(e.target.value)} />
        </OglField>
        <OglField name={t.replacement}>
          <input type="text" value={find.replacement} autoComplete="off" spellCheck={false} disabled={!find.editable}
            onChange={(e) => find.setReplacement(e.target.value)} />
        </OglField>
        <OglField name={t.scopeLabel}>
          <select value={find.scope} onChange={(e) => find.setScope(e.currentTarget.value as FindScope)}>
            {FIND_SCOPES.map((value) => <option key={value} value={value}>{t.scope[value]}</option>)}
          </select>
        </OglField>
        <OglCheck label={t.matchCase} checked={find.matchCase} onChange={() => find.setMatchCase(!find.matchCase)} />
        <OglCheck label={t.wholeWord} checked={find.wholeWord} onChange={() => find.setWholeWord(!find.wholeWord)} />
        <OglCheck label={t.ignoreDiacritics} checked={find.ignoreDiacritics} onChange={() => find.setIgnoreDiacritics(!find.ignoreDiacritics)} />
        <OglCheck label={t.wildcards} checked={find.wildcards} onChange={() => find.setWildcards(!find.wildcards)} />
        <div role="status" aria-live="polite">
          {find.query === "" ? null : find.total === 0 ? <OglEmpty>{t.none}</OglEmpty> : <OglTitleRow title={t.found(find.total)} />}
        </div>
        {/* ED-POB-06: the region is there before the first outcome, or a screen reader may miss it. */}
        <p className={find.message ? undefined : "visually-hidden"} role="status" aria-live="polite" aria-atomic="true" data-replace-outcome="">
          <span key={find.said}>{find.message}</span>
        </p>
        <div role="group" aria-label={t.hitsLabel}>
          {matches.slice(0, SHOWN_HITS).map((match, index) => (
            <div key={`${match.from}:${match.to}:${match.field?.cell?.join(",") ?? ""}:${match.field?.from ?? ""}`} className={oglStyles.flex}>
              <OglEntry icon="Search" title={snippet(find.doc, match) || t.inNote} onClick={() => jump(index)} />
              <OglButton kind="quiet" icon="Replace" disabled={!find.canReplace} aria-label={t.replaceHit(index + 1)} onClick={() => find.replaceAt(index)}>{t.replace}</OglButton>
            </div>
          ))}
        </div>
        {matches.length > SHOWN_HITS ? <p className={oglStyles.note}>{t.more(SHOWN_HITS, matches.length)}</p> : null}
        <GoTo editor={editor} onGone={onClose} />
        <OglFoot>
          <OglButton kind="quiet" onClick={onClose}>{t.close}</OglButton>
          <OglButton kind="primary" icon="Replace" disabled={!find.canReplace} onClick={find.replaceAll}>{t.replaceAll}</OglButton>
        </OglFoot>
      </div>
    </OglModal>
  );
}
