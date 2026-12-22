"use client";

/**
 * The host's formula dialog (WEB-V21-STEM-FORMULA-DIJALOG, laid out anew by ED-FORMULA-PROZOR): the formula drawn large
 * on top, shapes by tab, named fields and settings of the part being filled in, and the LaTeX text for those who write it.
 * The text is the only state that is saved; fields are read from it (shapes.ts). The result leaves through
 * `onConfirm({ kind, tex })`; nothing here touches a document.
 * KaTeX's HTML is the only markup injected, and `trust` is off in `renderTex`.
 */

import { Button, Dialog, useUiLocale } from "@ductura/ui";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import ogl from "../shell/ogl-dialog.module.css";
import { offerTex, type FormulaTab, type ShapeOffer } from "./catalogue.ts";
import styles from "./FormulaDialog.module.css";
import { FormulaGallery } from "./FormulaGallery.tsx";
import { drawable } from "./FormulaMath.tsx";
import { FormulaShapePanel } from "./FormulaShapePanel.tsx";
import { checkFormulaLimit, type FormulaKind } from "./limits.ts";
import { formulaDialogEn } from "./messages.en.ts";
import { formulaDialogHr } from "./messages.hr.ts";
import { renderTex } from "./render.ts";
import { buildShape, findShapes, shapeAtCaret, shapeKeys, type FoundShape, type ShapeOptions } from "./shapes.ts";
import { HOLE, applyTemplate, countHoles, hasHoles, nextHole } from "./templates.ts";
import { isMultiline } from "./units.ts";

import "katex/dist/katex.min.css";

export type FormulaDialogResult = { kind: FormulaKind; tex: string };

export type FormulaDialogProps = {
  open: boolean;
  kind: FormulaKind;
  /** The formula being changed; empty when inserting a new one. */
  initialTex?: string;
  /** A new formula may still go on its own line or into the sentence; a saved one stays where it is. */
  canChoosePlace?: boolean;
  /** Return false when the editor refuses the formula: the dialog stays open and keeps the text. */
  onConfirm: (result: FormulaDialogResult) => boolean | void;
  onClose: () => void;
};

/** `active` is the part whose fields are shown; its values also remember places an option has hidden. */
type Draft = { tex: string; active: FoundShape | null };
type Focus = { on: "field"; key: string; caret?: number } | { on: "text"; from: number; to: number; quiet?: boolean };

const MAX_UNDO = 50;
const startOf = (tex: string): Draft => {
  const shapes = findShapes(tex);
  // A formula that is one single shape opens with its fields; in a longer one the student picks the part.
  return { tex, active: shapes[0]?.at === 0 && shapes[0].end === tex.length ? shapes[0] : null };
};

export function FormulaDialog({ open, kind, initialTex = "", canChoosePlace = false, onConfirm, onClose }: FormulaDialogProps) {
  const t = useUiLocale() === "en" ? formulaDialogEn : formulaDialogHr;
  const [draft, setDraft] = useState<Draft>(() => startOf(initialTex));
  const [tab, setTab] = useState<FormulaTab>("basic");
  const [place, setPlace] = useState<FormulaKind>(kind);
  const [refused, setRefused] = useState(false);
  const [past, setPast] = useState<Draft[]>([]);
  const lastStep = useRef("");
  const text = useRef<HTMLTextAreaElement | null>(null);
  const firstTab = useRef<HTMLButtonElement | null>(null);
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const target = useRef<string | null>(null); // the field new parts go into; null is the whole text
  const focus = useRef<Focus | null>(null);
  const blanksId = useId();

  const reset = (next: Draft) => {
    setDraft(next); setPlace(kind); setRefused(false); setPast([]); setTab("basic");
    lastStep.current = ""; target.current = null; focus.current = null;
  };
  // A kept-mounted dialog starts a new session on every opening or new target: no stale draft or message.
  useEffect(() => { if (open) reset(startOf(initialTex)); }, [open, initialTex, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const { tex, active } = draft;
  const shapes = useMemo(() => findShapes(tex), [tex]);
  const limit = checkFormulaLimit(tex, place);
  const holes = countHoles(tex);
  const preview = useMemo(() => renderTex(drawable(tex), place === "block"), [tex, place]);
  const typed = tex.trim() !== "";
  const wrongPlace = place === "inline" && isMultiline(tex);
  const message = refused ? t.refused
    : limit.reason === "too-long" ? t.tooLong(limit.length, limit.max)
    : wrongPlace ? t.blockOnly
    : typed && !preview.ok ? t.broken
    : undefined;
  const canConfirm = limit.ok && holes === 0 && preview.ok;

  // Fields of a new part exist only after React has drawn them, so the focus is set here.
  useLayoutEffect(() => {
    const want = focus.current;
    focus.current = null;
    if (!want) return;
    if (want.on === "text") {
      if (!want.quiet) text.current?.focus();
      text.current?.setSelectionRange(want.from, want.to);
      return;
    }
    const input = inputs.current.get(want.key);
    input?.focus();
    if (want.caret !== undefined) input?.setSelectionRange(want.caret, want.caret);
  });

  /** One change of the draft; typing in the same place is one step of "undo". */
  const change = (next: Draft, step = "") => {
    if (step === "" || step !== lastStep.current) setPast((all) => [...all.slice(1 - MAX_UNDO), draft]);
    lastStep.current = step;
    setDraft(next);
    setRefused(false);
  };
  const rebuild = (shape: FoundShape, opts: ShapeOptions, values: Record<string, string>): Draft => {
    const built = buildShape(shape.id, opts, values);
    const spans = Object.fromEntries(Object.entries(built.spans).map(([key, [a, b]]) => [key, [a + shape.at, b + shape.at] as [number, number]]));
    return {
      tex: tex.slice(0, shape.at) + built.tex + tex.slice(shape.end),
      active: { ...shape, opts, values, spans, end: shape.at + built.tex.length },
    };
  };
  const setField = (key: string, value: string) => {
    if (active) change(rebuild(active, active.opts, { ...active.values, [key]: value }), `${active.at}:${active.id}:${key}`);
  };
  const setOptions = (opts: ShapeOptions) => { if (active) { target.current = null; change(rebuild(active, opts, active.values)); } };
  /** After typing in the text the shown part is read again, or closed when it is no longer there. */
  const setText = (next: string) => {
    const grown = next.length - tex.length;
    const same = active && findShapes(next).find((s) => s.id === active.id && (s.at === active.at || s.end === active.end + grown));
    change({ tex: next, active: same ? { ...same, values: { ...active.values, ...same.values } } : null }, "text");
  };

  const focusPlace = (shape: FoundShape) => {
    const keys = shapeKeys(shape.id, shape.opts);
    const key = keys.find((k) => !shape.values[k]?.trim()) ?? keys[0];
    target.current = key ?? null;
    if (key) focus.current = { on: "field", key };
  };
  const openShape = (shape: FoundShape) => { focusPlace(shape); setDraft({ tex, active: shape }); };

  /** Puts `piece` where the student last was: in the field, or in the whole text. */
  const insert = (piece: string, what: "shape" | "sign" | "ready") => {
    const key = active && target.current && inputs.current.has(target.current) ? target.current : null;
    const el = key ? inputs.current.get(key)! : text.current;
    const old = key ? active!.values[key] ?? "" : tex;
    const from = Math.min(el?.selectionStart ?? old.length, old.length);
    let to = Math.max(from, Math.min(el?.selectionEnd ?? old.length, old.length));
    if (from === to && old[from] === HOLE) to += 1;
    const put = applyTemplate(old, from, to, piece);
    const added = put.tex.length - (old.length - (to - from));
    const next: Draft = key ? rebuild(active!, active!.opts, { ...active!.values, [key]: put.tex }) : { tex: put.tex, active: null };
    const at = key ? next.active!.spans[key]![0] + from : from;
    if (what === "shape") {
      const own = findShapes(put.tex.slice(from, from + added))[0];
      if (own && own.at === 0) {
        const move = ([a, b]: [number, number]): [number, number] => [a + at, b + at];
        const shape = { ...own, at, end: own.end + at, spans: Object.fromEntries(Object.entries(own.spans).map(([k, s]) => [k, move(s)])) };
        focusPlace(shape);
        change({ tex: next.tex, active: shape });
        return;
      }
    }
    if (key) focus.current = { on: "field", key, caret: from + added };
    else focus.current = { on: "text", from: from + added, to: from + added, quiet: what === "ready" };
    change(next);
  };
  const insertShape = (offer: ShapeOffer) => insert(offerTex(offer), "shape");

  const continueAfter = () => {
    if (!active) return;
    target.current = null;
    focus.current = { on: "text", from: active.end, to: active.end };
    setDraft({ tex, active: null });
  };
  const goToBlank = () => {
    const inField = active && target.current ? active.spans[target.current]?.[1] ?? 0 : null;
    const at = nextHole(tex, inField ?? text.current?.selectionEnd ?? 0);
    if (at === -1) return;
    const shape = shapeAtCaret(shapes, at);
    const key = shape && Object.keys(shape.spans).find((k) => shape.spans[k]![0] === at && shape.values[k] === "");
    if (shape && key) {
      target.current = key;
      focus.current = { on: "field", key };
      setDraft({ tex, active: shape });
    } else {
      target.current = null;
      focus.current = { on: "text", from: at, to: at + 1 };
      setDraft({ tex, active: null });
    }
  };
  const undo = () => {
    const last = past.at(-1);
    if (!last) return;
    setPast(past.slice(0, -1));
    lastStep.current = ""; target.current = null;
    setDraft(last);
    setRefused(false);
  };
  const onTextKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Tab" || event.shiftKey) return;
    const at = nextHole(tex, event.currentTarget.selectionEnd);
    if (at === -1) return;
    event.preventDefault();
    // The shared Dialog would otherwise move the focus on to the next control.
    event.stopPropagation();
    event.currentTarget.setSelectionRange(at, at + 1);
  };
  const confirm = () => {
    if (!canConfirm) return;
    if (onConfirm({ kind: place, tex: tex.trim() }) === false) setRefused(true);
  };

  return (
    <Dialog open={open} sheet wide initialFocus={initialTex ? text : firstTab} title={place === "inline" ? t.inlineTitle : t.title} onClose={onClose} error={message}
      actions={<>
        <Button type="button" tone="quiet" onClick={onClose}>{t.cancel}</Button>
        <Button type="button" disabled={!canConfirm} aria-describedby={holes ? blanksId : undefined} onClick={confirm}>{t.confirm}</Button>
      </>}>
      <div className={styles.stage}>
        <div className={`${styles.math} ${styles.preview}`} role="group" aria-label={t.previewLabel} data-ok={preview.ok ? "" : undefined}>
          {typed && limit.reason !== "too-long"
            // KaTeX output with trust off (render.ts).
            ? <span dangerouslySetInnerHTML={{ __html: preview.html }} />
            : <span className={styles.empty}>{t.previewEmpty}</span>}
        </div>
        <div className={styles.bar}>
          <span id={blanksId} role="status">{hasHoles(tex) ? t.blanks(holes) : ""}</span>
          {holes ? (
            <button type="button" className={ogl.soft} onMouseDown={(event) => event.preventDefault()} onClick={goToBlank}>{t.nextBlank}</button>
          ) : null}
          <span className={styles.edits}>
            <button type="button" className={ogl.quiet} disabled={past.length === 0} onClick={undo}>{t.undo}</button>
            <button type="button" className={ogl.quiet} disabled={!typed}
              onClick={() => { target.current = null; change({ tex: "", active: null }); }}>{t.clear}</button>
          </span>
        </div>
      </div>

      <FormulaGallery tab={tab} t={t} tabRef={(element) => { if (element) firstTab.current = element; }} onTab={setTab} onShape={insertShape}
        onText={(piece) => insert(piece, "sign")} onReady={(piece) => insert(piece, "ready")} />

      {shapes.length > 1 || (shapes.length === 1 && !active) ? (
        <div className={styles.parts} role="group" aria-label={t.parts}>
          <span className={styles.label}>{t.parts}</span>
          {shapes.map((shape, i) => (
            <button key={`${shape.at}-${shape.id}`} type="button" aria-pressed={active?.at === shape.at && active.id === shape.id} onClick={() => openShape(shape)}>
              {i + 1}. {t.shapeNames[shape.id].toLocaleLowerCase()}
            </button>
          ))}
        </div>
      ) : null}

      {active ? (
        <FormulaShapePanel key={`${active.at}-${active.id}`} id={active.id} opts={active.opts} values={active.values} t={t}
          inputRef={(key, element) => { if (element) inputs.current.set(key, element); else inputs.current.delete(key); }}
          onField={setField} onFocusField={(key) => { target.current = key; }} onOptions={setOptions} onContinue={continueAfter} />
      ) : null}

      <div className={styles.source}>
        <label className={ogl.field}><span>{t.field}</span>
          <textarea ref={text} value={tex} rows={2} spellCheck={false} placeholder={t.placeholder} onFocus={() => { target.current = null; }}
            onChange={(event) => setText(event.target.value)} onKeyDown={onTextKey} /></label>
        <p className={ogl.note}>{t.counter(limit.length, limit.max)}. <span data-formula-word-waiting="">{t.wordWaiting}</span></p>
      </div>

      {canChoosePlace ? (
        <fieldset className={styles.place}>
          <legend className={styles.label}>{t.placeLabel}</legend>
          {(["block", "inline"] as const).map((value) => (
            <label key={value} className={styles.switch}>
              <input type="radio" name={`${blanksId}-place`} checked={place === value} onChange={() => { setPlace(value); setRefused(false); }} />
              <span>{value === "block" ? t.placeBlock : t.placeInline}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
    </Dialog>
  );
}
