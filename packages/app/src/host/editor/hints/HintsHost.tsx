"use client";

// ED-82: the hints in the text, as in the prototype: while the work can be written, the hint kinds the
// student keeps on in "Što Ductura podcrtava dok pišete" get a quiet dotted underline, and a click on
// one opens its explanation with the prototype's actions (replace, join, insert a citation, mark
// [izvor], open the glossary, accept a transition). Rendered inside the LocalDocumentProvider next to
// MarksHost; it only draws, and the text changes only when the student picks an action.
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Popover } from "@ductura/ui";

import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { useEscLayer } from "@/components/editor/esc-layers";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { requestCiteAtCaret } from "../../../../../../src/components/editor/triggers/TriggerPopover.tsx";
import { HELP_CHANGED, settingsKey, workHelpKey, type HelpChange } from "../../../../../../src/components/editor/help/preferences.ts";
import { expansionKey, expansionPlugin } from "../phrases/expansion";
import { loadTerms } from "../right/pregled-model";
import { requestPregledView } from "../right/pregled-view";
import { useCommitFix } from "../fix-checkpoint/use-commit-fix";
import { useStudentToast } from "../../student/toast/StudentToasts";
import { hintsAt, replacementFor, type Hint } from "./hints-model";
import { insertHintPhrase, markHintedSource, replaceHinted } from "./hints-insert";
import { adviceRanges, hintsPlugin, KEY, REFRESH, type Read } from "./hints-plugin";
import { hintsForWork, readTransOk, transOkKey } from "./hints-store";
import { hintsHr as t } from "./messages.hr";
import { textFixesMessagesHr } from "../../../../../../src/components/editor/text-fixes/messages.hr.ts";
import styles from "./Hints.module.css";

export { adviceRanges };

const storage = (): Storage | null => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } };

type Pick = { rect: { left: number; right: number; top: number; bottom: number }; hint: Hint };

export function HintsHost({ scope, workId }: { scope: string; workId: string }) {
  const editor = useLocalEditor();
  const commit = useCommitFix(editor);
  const toast = useStudentToast();
  const workKey = workHelpKey(scope, workId);
  const okKey = transOkKey(scope, workId);
  const read = useRef<Read>({ enabled: new Set(), glossary: [], transOk: new Set() });
  const [pick, setPick] = useState<Pick | null>(null);
  const [phrases, setPhrases] = useState(false);
  // The popover's anchor: the text itself (Escape returns the focus there).
  const anchor = useMemo(() => ({ current: editor && !editor.isDestroyed ? editor.view.dom : null }), [editor]);

  useEscLayer(pick !== null, () => { setPick(null); setPhrases(false); }, { popover: true, returnTo: () => anchor.current });

  useEffect(() => {
    if (!editor || editor.isDestroyed || !scope) return;
    editor.registerPlugin(expansionPlugin(scope));
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(expansionKey); };
  }, [editor, scope]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const load = (change?: HelpChange) => {
      const enabled = hintsForWork(storage(), workKey, change);
      if (!enabled) return false;
      read.current = { enabled, glossary: loadTerms(storage(), workId), transOk: readTransOk(storage(), okKey) };
      return true;
    };
    load();
    editor.registerPlugin(hintsPlugin(() => {
      // The glossary is edited in the Pregled group of this page; it is read again with each change.
      read.current = { ...read.current, glossary: loadTerms(storage(), workId) };
      return read.current;
    }, () => editor.isEditable));
    const refresh = () => { if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(REFRESH, true).setMeta("addToHistory", false)); };
    const onHelp = (event: Event) => { if (load((event as CustomEvent<HelpChange>).detail)) refresh(); };
    const onStorage = (event: StorageEvent) => { if (event.key === null || event.key === workKey || event.key === settingsKey || event.key === okKey) { load(); refresh(); } };
    window.addEventListener(HELP_CHANGED, onHelp);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(HELP_CHANGED, onHelp);
      window.removeEventListener("storage", onStorage);
      if (!editor.isDestroyed) editor.unregisterPlugin(KEY);
    };
  }, [editor, workId, okKey, workKey]);

  // One click on an underlined place opens its hint; a mark of the text keeps its own popover.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const dom = editor.view.dom;
    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!editor.isEditable || !target?.closest("[data-hint]") || target.closest("[data-mark]") || !editor.state.selection.empty) { setPick(null); return; }
      const hit = editor.view.posAtCoords({ left: event.clientX, "top": event.clientY });
      const hint = hit ? hintsAt(KEY.getState(editor.state)?.hints ?? [], hit.pos)[0] : undefined;
      setPhrases(false);
      setPick(hint ? { rect: { top: event.clientY - 9, left: event.clientX, right: event.clientX, bottom: event.clientY + 9 }, hint } : null);
    };
    dom.addEventListener("click", onClick);
    return () => dom.removeEventListener("click", onClick);
  }, [editor]);
  if (!editor || editor.isDestroyed || !pick) return null;
  const h = pick.hint;
  const done = () => { setPick(null); setPhrases(false); };
  // R-139: without the point before it nothing changes, the underline stays and the student reads why.
  const through = { commit, done: (result: { message?: string }) => { if (result.message) toast(result.message); } };
  const replace = (alt: string) => {
    done();
    if (!editor.isEditable) return;
    replaceHinted(editor, h, alt, through);
  };
  const cite = () => {
    done();
    editor.chain().setTextSelection(h.to).focus().run();
    // The source list opens at a focused caret; focus settles before the next frame.
    requestAnimationFrame(() => { if (!editor.isDestroyed && !requestCiteAtCaret(editor)) requestPanel("sources"); });
  };
  const hole = () => { done(); if (editor.isEditable) markHintedSource(editor, h, through); };
  const glossary = () => { done(); requestPanel("review"); requestPregledView("pojmovnik"); };
  const accept = (key: string) => {
    done();
    const ok = readTransOk(storage(), okKey);
    ok.add(key);
    try { storage()?.setItem(okKey, JSON.stringify([...ok])); } catch { /* The choice holds for this page. */ }
    read.current = { ...read.current, transOk: ok };
    editor.view.dispatch(editor.state.tr.setMeta(REFRESH, true).setMeta("addToHistory", false));
  };
  const phrase = (text: string) => {
    done();
    if (!editor.isEditable) return;
    insertHintPhrase(editor, h, text, through);
  };

  const title = h.kind === "colloq" || h.kind === "absolute" || h.kind === "first" ? t.kt[h.kind][0]
    : h.kind === "term" ? t.term[h.sub] : h.kind === "typo" ? textFixesMessagesHr.notes.title : t[h.kind].title;
  return (
    <Popover open anchor={anchor} getAnchorRect={() => pick.rect} label={title} onClose={() => { setPick(null); setPhrases(false); }}>
    <div className={styles.pop} data-hint-pop={h.kind}>
      <p><b>{title}</b></p>
      {(h.kind === "colloq" || h.kind === "absolute" || h.kind === "first") && <>
        <p>{t.kt[h.kind][1]}</p>
        {h.alts.length > 0 && <>
          <p className={styles.muted}>{t.replaceWith}</p>
          <div className={styles.actions}>{h.alts.map((alt) => <Button size="small" key={alt} onClick={() => replace(alt)}>{replacementFor(h, h.word, alt)}</Button>)}</div>
        </>}
      </>}
      {h.kind === "claim" && <>
        <p>{t.claim.why}</p>
        <p className={styles.muted}>{t.claim.example}</p>
        <div className={styles.actions}>
          <Button size="small" onClick={cite}>{t.claim.cite}</Button>
          <Button size="small" tone="quiet" onClick={hole}>{t.claim.hole}</Button>
        </div>
      </>}
      {h.kind === "long" && <><p>{t.long.why}</p><p className={styles.muted}>{t.long.example}</p></>}
      {h.kind === "typo" && <p>{textFixesMessagesHr.notes.kind[h.note]}</p>}
      {h.kind === "passive" && <p>{t.passive.text(h.n)}</p>}
      {h.kind === "term" && <>
        <p>{t.term.why}</p>
        {h.def && <p className={styles.quote}>{h.def}</p>}
        <div className={styles.actions}><Button tone="quiet" onClick={glossary}>{t.term.open}</Button></div>
      </>}
      {h.kind === "abbr" && <>
        <p>{t.abbr.text(h.ab, h.full)}</p>
        {h.full && <div className={styles.actions}><Button onClick={() => replace(`${h.full} (${h.ab})`)}>{t.abbr.write}</Button></div>}
      </>}
      {h.kind === "trans" && <>
        <p>{t.trans.text}</p>
        <p className={styles.muted}>{t.trans.prev}</p>
        <p className={styles.quote}>{h.prev.replaceAll("￼", "")}</p>
        {phrases && <ul className={styles.phrases}>{t.trans.list.map((x) => <li key={x}><Button tone="quiet" onClick={() => phrase(x)}>{x}</Button></li>)}</ul>}
        <div className={styles.actions}>
          {!phrases && <Button onClick={() => setPhrases(true)}>{t.trans.phrases}</Button>}
          <Button tone="quiet" onClick={() => accept(h.key)}>{t.trans.ok}</Button>
        </div>
      </>}
      {h.kind === "short" && <>
        <p>{t.short.text(h.first)}</p>
        <p className={styles.muted}>{t.short.joined}</p>
        <p className={styles.quote}>{h.joined}</p>
        <div className={styles.actions}><Button onClick={() => replace(h.joined)}>{t.short.join}</Button></div>
      </>}
    </div>
    </Popover>
  );
}
