"use client";

import { cssZoomOf, Popover } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useEffect, useRef, useState } from "react";

import { useEscLayer } from "../esc-layers";
import type { SpellingController } from "./controller";
import { editorSpellingHr as t } from "./messages.hr";
import { hitAt, replaceHit, type SpellHit } from "./plugin";
import styles from "./SpellingPopover.module.css";

type Props = { editor: Editor | null; controller: SpellingController; onMessage?: (text: string) => void };
type Open = { hit: SpellHit; suggestions: string[]; rect: DOMRect };

/** Click on an underlined word: suggestions, "Dodaj u moj rječnik" and "Zanemari u ovom radu". */
export function SpellingPopover({ editor, controller, onMessage }: Props) {
  const [open, setOpen] = useState<Open | null>(null);
  const anchor = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    const onClick = (event: MouseEvent) => {
      const context = event.type === "contextmenu";
      if (context && (event.defaultPrevented || event.shiftKey || event.button !== 2 ||
          (!event.clientX && !event.clientY) || ("pointerType" in event && event.pointerType === "touch"))) return;
      if (editor.isDestroyed || !editor.isEditable) { setOpen(null); return; }
      const el = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-spell]") : null;
      if (!el || !controller.speller) { setOpen(null); return; }
      const hit = hitAt(editor.state, editor.view.posAtDOM(el, 0));
      if (!hit) { setOpen(null); return; }
      // ED-POB-12: claim only a live hit, before the general text menu's bubble listener.
      if (context) {
        // Leave selected text to the normal menu so Copy and Cut remain available.
        const { empty, from, to } = editor.state.selection;
        if (!empty && from < hit.pos + hit.word.length && to > hit.pos) {
          setOpen(null);
          return;
        }
        event.preventDefault();
        event.stopPropagation();
      }
      let suggestions: string[] = [];
      try { suggestions = controller.speller.suggest(hit.word).slice(0, 5); } catch { /* no suggestions */ }
      setOpen({ hit, suggestions, rect: el.getBoundingClientRect() });
    };
    dom.addEventListener("click", onClick);
    dom.addEventListener("contextmenu", onClick, true);
    return () => {
      dom.removeEventListener("click", onClick);
      dom.removeEventListener("contextmenu", onClick, true);
    };
  }, [editor, controller]);

  useEffect(() => {
    const a = anchor.current;
    if (!a || !open) return;
    // The rect is viewport px; inside the editor's zoom the anchor's own px are divided by it.
    const z = cssZoomOf(a);
    Object.assign(a.style, { top: `${open.rect.top / z}px`, left: `${open.rect.left / z}px`, width: `${open.rect.width / z}px`, height: `${open.rect.height / z}px` });
  }, [open]);

  const close = () => { setOpen(null); if (editor && !editor.isDestroyed) editor.view.focus(); };
  useEscLayer(open !== null, close, { popover: true });
  const run = (fn: () => void) => { if (open) { fn(); } close(); };
  return <>
    <span ref={anchor} className={styles.anchor} aria-hidden="true" />
    <Popover open={open !== null} anchor={anchor} label={t.popoverTitle} onClose={close}>
      {open && <div className={styles.body}>
        <p className={styles.unknown}>{t.unknown.replace("{word}", open.hit.word)}</p>
        {open.suggestions.length ? <>
          <div className={styles.heading}>{t.replaceWith}</div>
          {open.suggestions.map((s) => <button key={s} type="button" className={styles.item}
            onClick={() => run(() => {
              if (!editor || editor.isDestroyed || !editor.isEditable) return;
              const hit = hitAt(editor.state, open.hit.pos);
              if (hit?.pos === open.hit.pos && hit.word === open.hit.word) editor.view.dispatch(replaceHit(editor.state, hit, s));
            })}>{s}</button>)}
        </> : <p className={styles.none}>{t.noSuggestions}</p>}
        <button type="button" className={styles.item} onClick={() => run(() => { controller.addToMine(open.hit.word); onMessage?.(t.toastAdded); })}>
          {t.addToMine}<small>{t.addToMineHint}</small></button>
        <button type="button" className={styles.item} onClick={() => run(() => { controller.ignoreInWork(open.hit.word); onMessage?.(t.toastIgnored); })}>
          {t.ignoreInWork}<small>{t.ignoreInWorkHint}</small></button>
      </div>}
    </Popover>
  </>;
}
