"use client";

// ED-POB-95: a small field beside the formula. It shows the drawing while the text is typed, changes the
// document only when confirmed, and hands what was begun over to the window with the shapes.
import { useUiLocale } from "@ductura/ui";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";

import { isPicturePaste } from "./copy.ts";
import { FormulaCopy } from "./FormulaCopy.tsx";
import { FormulaHtml } from "./FormulaHtml.tsx";
import { drawable, stretchBars } from "./FormulaMath.tsx";
import { useKatex } from "./katex.ts";
import styles from "./FormulaPopover.module.css";
import { checkFormulaLimit, type FormulaKind } from "./limits.ts";
import type { Macros } from "./macros.ts";
import { formulaDialogEn } from "./messages.en.ts";
import { formulaDialogHr } from "./messages.hr.ts";
import { renderTex } from "./render.ts";
import { problemSentence, texProblem } from "./tex-errors.ts";

export type FormulaPopoverProps = {
  kind: FormulaKind;
  initialTex: string;
  /** Where the formula stands in the window; read again when the page scrolls or changes size. */
  anchor: () => DOMRect | null;
  /** False when the editor refuses the formula: the field stays open and keeps the text. */
  onApply: (tex: string) => boolean;
  onWindow: (tex: string) => void;
  onClose: () => void;
  macros?: Macros;
};

const GAP = 8;

export function FormulaPopover({ kind, initialTex, anchor, onApply, onWindow, onClose, macros }: FormulaPopoverProps) {
  const locale = useUiLocale();
  const t = locale === "en" ? formulaDialogEn : formulaDialogHr;
  const [tex, setTex] = useState(initialTex);
  const [note, setNote] = useState("");
  const box = useRef<HTMLDivElement | null>(null);
  const field = useRef<HTMLTextAreaElement | null>(null);
  const id = useId();
  const display = kind === "block";
  const drawing = useKatex();
  const preview = renderTex(drawable(tex), display, undefined, macros);
  const limit = checkFormulaLimit(tex, kind);
  const problem = locale === "en" ? null : texProblem(drawable(tex), display, macros);
  const message = note || (limit.reason === "too-long" ? t.tooLong(limit.length, limit.max)
    : problem ? problemSentence(tex, problem)
    : drawing === "failed" ? t.drawingFailed
    : drawing !== "ready" ? t.drawingLoading
    : tex.trim() && !preview.ok ? t.broken : "");
  const ready = limit.ok && preview.ok && !tex.includes("□");

  const apply = () => {
    if (!ready) return false;
    if (tex === initialTex) { onClose(); return true; }
    const applied = onApply(tex.trim());
    if (!applied) setNote(t.refused);
    return applied;
  };

  useLayoutEffect(() => {
    const place = () => {
      const el = box.current;
      const at = anchor();
      if (!el || !at) return;
      const { offsetWidth: width, offsetHeight: height } = el;
      const under = at.bottom + GAP;
      const y = under + height <= window.innerHeight || at.top - GAP - height < 0 ? under : at.top - GAP - height;
      el.style.left = `${Math.max(GAP, Math.min(at.left + at.width / 2 - width / 2, window.innerWidth - width - GAP))}px`;
      el.style.top = `${Math.max(GAP, Math.min(y, window.innerHeight - height - GAP))}px`;
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  });

  useEffect(() => { field.current?.focus(); field.current?.select(); }, []);

  // A press elsewhere keeps what is right and drops nothing that is not: an unchanged or unfinished field just closes.
  const outside = useRef(() => {});
  outside.current = () => { if (tex === initialTex || !ready) onClose(); else apply(); };
  useEffect(() => {
    const press = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) outside.current(); };
    document.addEventListener("pointerdown", press, true);
    return () => document.removeEventListener("pointerdown", press, true);
  }, []);

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(); }
    else if (event.key === "Enter" && event.target === field.current) { event.preventDefault(); apply(); }
  };
  const onPaste = (event: ClipboardEvent) => {
    if (!isPicturePaste(event.clipboardData)) return;
    event.preventDefault();
    setNote(t.pictureStays);
  };

  return createPortal(
    <div ref={box} className={styles.field} role="dialog" aria-label={kind === "block" ? t.title : t.inlineTitle} data-formula-field="" onKeyDown={onKey}>
      <div className={styles.preview} aria-label={t.previewLabel} role="group">
        {tex.trim() && limit.reason !== "too-long" ? <FormulaHtml html={stretchBars(preview.html)} /> : null}
      </div>
      <textarea ref={field} id={id} aria-label={t.field} data-work-text="" rows={2} spellCheck={false} value={tex} aria-invalid={message ? true : undefined}
        aria-describedby={`${id}-message`} onPaste={onPaste} onChange={(event) => { setTex(event.target.value); setNote(""); }} />
      <p id={`${id}-message`} className={styles.message} aria-live="polite">{message}</p>
      <div className={styles.actions}>
        <button type="button" className={styles.apply} disabled={!ready} onClick={apply}>{t.confirm}</button>
        <button type="button" onClick={() => onWindow(tex)}>{t.openWindow}</button>
        <FormulaCopy tex={tex} display={display} t={t} macros={macros} />
      </div>
    </div>,
    // Inside the shell the field takes the editor's theme and type.
    document.body,
  );
}
