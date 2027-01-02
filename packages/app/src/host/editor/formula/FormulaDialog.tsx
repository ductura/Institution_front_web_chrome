"use client";

/**
 * The host's formula dialog (WEB-V21-STEM-FORMULA-DIJALOG, laid out anew by ED-FORMULA-PROZOR), read from top to bottom:
 * the formula drawn large, the fields of the part being filled in, what else can be added, and, closed until it is needed,
 * the LaTeX text. An empty dialog shows only the drawing and the tiles.
 * The text is the only state that is saved; fields are read from it (shapes.ts). The result leaves through
 * `onConfirm({ kind, tex })`; nothing here touches a document.
 * KaTeX's HTML is the only markup injected, and `trust` is off in `renderTex`.
 */

import { Dialog, useUiLocale } from "@ductura/ui";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";

import { OglIcon } from "@/components/editor/ogl-dialog/parts";

import ogl from "../shell/ogl-dialog.module.css";
import { BalanceNote } from "./BalanceNote.tsx";
import { offerTex, tabOfShape, type FormulaTab, type ShapeOffer } from "./catalogue.ts";
import styles from "./FormulaDialog.module.css";
import { isPicturePaste } from "./copy.ts";
import { dimensionHint } from "./dimensions.ts";
import { FormulaCopy } from "./FormulaCopy.tsx";
import { FormulaGallery } from "./FormulaGallery.tsx";
import { FormulaHtml } from "./FormulaHtml.tsx";
import { drawable, stretchBars } from "./FormulaMath.tsx";
import { FormulaShapePanel, type NestedPart } from "./FormulaShapePanel.tsx";
import { checkFormulaLimit, type FormulaKind } from "./limits.ts";
import { MacrosPanel } from "./MacrosPanel.tsx";
import { NO_MACROS, type Macros } from "./macros.ts";
import { formulaDialogEn } from "./messages.en.ts";
import { formulaDialogHr } from "./messages.hr.ts";
import { renderTex } from "./render.ts";
import { markPlaces, tagPlaces } from "./places.ts";
import { problemSentence, texProblem } from "./tex-errors.ts";
import { buildShape, findShapes, shapeAtCaret, shapeKeys, type FoundShape, type ShapeOptions } from "./shapes.ts";
import { HOLE, applyTemplate, countHoles, hasHoles, nextHole } from "./templates.ts";
import { isMultiline } from "./units.ts";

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
  /** The macros of the work, and where to save a changed list; without `onMacros` the work cannot have any. */
  macros?: Macros;
  onMacros?: ((macros: Macros) => boolean) | undefined;
};

/** `active` is the part whose fields are shown; its values also remember places an option has hidden. */
type Draft = { tex: string; active: FoundShape | null };
type Focus = { on: "tab" } | { on: "part" } | { on: "field"; key: string; caret?: number; all?: boolean } | { on: "text"; from: number; to: number; quiet?: boolean };

const MAX_UNDO = 50;
const startOf = (tex: string): Draft => {
  const shapes = findShapes(tex);
  // A formula that is one single shape opens with its fields; in a longer one the student picks the part.
  return { tex, active: shapes[0]?.at === 0 && shapes[0].end === tex.length ? shapes[0] : null };
};
const isChemistry = ({ active }: Draft) => active?.id === "substance" || active?.id === "reaction";
/** No field can reach this formula, so its text has to be in sight. */
const onlyText = ({ tex, active }: Draft, macros: Macros) =>
  tex.trim() !== "" && !active && (findShapes(tex).length === 0 || !renderTex(drawable(tex), true, undefined, macros).ok);

export function FormulaDialog({ open, kind, initialTex = "", canChoosePlace = false, onConfirm, onClose, macros = NO_MACROS, onMacros }: FormulaDialogProps) {
  const locale = useUiLocale();
  const t = locale === "en" ? formulaDialogEn : formulaDialogHr;
  const [picture, setPicture] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => startOf(initialTex));
  const [tab, setTab] = useState<FormulaTab>(() => tabOfShape(startOf(initialTex).active?.id));
  const [place, setPlace] = useState<FormulaKind>(kind);
  const [refused, setRefused] = useState(false);
  const [past, setPast] = useState<Draft[]>([]);
  const lastStep = useRef("");
  const text = useRef<HTMLTextAreaElement | null>(null);
  const firstTab = useRef<HTMLButtonElement | null>(null);
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const parts = useRef<HTMLDivElement | null>(null);
  const source = useRef<HTMLDetailsElement | null>(null);
  const target = useRef<string | null>(null); // the field new parts go into; null is the whole text
  const [into, setInto] = useState<string | null>(null); // the same, for the line above the tabs
  const focus = useRef<Focus | null>(null);
  const blanksId = useId();
  const drawing = useRef<HTMLDivElement | null>(null);
  const [where, setWhere] = useState("");

  const aim = (key: string | null) => { target.current = key; setInto(key); };
  /** Focus for a draft that has just been put in place: its fields, its parts, its text or the first tab. */
  const land = (next: Draft, all = false) => {
    if (next.active) focusPlace(next.active, all);
    else if (next.tex.trim() === "") focus.current = { on: "tab" };
    else focus.current = onlyText(next, macros) ? { on: "text", from: next.tex.length, to: next.tex.length } : { on: "part" };
  };
  const reset = (next: Draft) => {
    setDraft(next); setPlace(kind); setRefused(false); setPicture(false); setPast([]); setTab(tabOfShape(next.active?.id));
    lastStep.current = "";
    setWhere("");
    aim(null);
    if (source.current) source.current.open = onlyText(next, macros);
    land(next, canChoosePlace);
  };
  // A kept-mounted dialog starts a new session on every opening or new target: no stale draft or message.
  useEffect(() => { if (open) reset(startOf(initialTex)); }, [open, initialTex, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const { tex, active } = draft;
  const shapes = useMemo(() => findShapes(tex), [tex]);
  const limit = checkFormulaLimit(tex, place);
  const holes = countHoles(tex);
  const preview = useMemo(() => renderTex(drawable(tex), place === "block", undefined, macros), [tex, place, macros]);
  const typed = tex.trim() !== "";
  // ED-POB-45: the drawing that is shown knows its fields; a formula that does not draw stays as it is.
  const marked = useMemo(() => {
    const mark = markPlaces(tex, shapes);
    const drawn = preview.ok && mark.places.length ? renderTex(drawable(mark.tex), place === "block", undefined, macros) : null;
    return drawn?.ok ? { html: drawn.html, places: mark.places } : { html: preview.html, places: [] };
  }, [tex, shapes, preview, place, macros]);
  const wrongPlace = place === "inline" && isMultiline(tex);
  // TEH-9: in Croatian the message says what is wrong and where.
  const brokenMessage = () => {
    const problem = locale === "en" ? null : texProblem(drawable(tex), place === "block", macros);
    return problem ? problemSentence(tex, problem) : t.broken;
  };
  const message = refused ? t.refused
    : limit.reason === "too-long" ? t.tooLong(limit.length, limit.max)
    : wrongPlace ? t.blockOnly
    : picture ? t.pictureStays
    : typed && !preview.ok ? brokenMessage()
    : undefined;
  const title = useMemo(() => isChemistry(startOf(initialTex)) ? t.chemTitle : kind === "inline" ? t.inlineTitle : t.title, [initialTex, kind, t]);
  const aimed = active && into ? t.fields[active.id]?.[into] ?? t.countedField(active.id, into) : null;
  const canConfirm = limit.ok && holes === 0 && preview.ok;
  const hint = canConfirm && !message ? dimensionHint(tex) : null;

  // The text opens by itself when nothing else can change the formula; the student may close it again.
  const needsText = useMemo(() => onlyText(draft, macros), [draft, macros]) || limit.reason === "too-long";
  useLayoutEffect(() => { if (needsText && source.current) source.current.open = true; }, [needsText]);

  // Fields of a new part exist only after React has drawn them, so the focus is set here.
  useLayoutEffect(() => {
    const want = focus.current;
    focus.current = null;
    if (!want) return;
    if (want.on === "tab") { firstTab.current?.focus(); return; }
    if (want.on === "part") { parts.current?.querySelector("button")?.focus(); return; }
    if (want.on === "text") {
      // A closed <details> cannot take the focus.
      if (!want.quiet) { if (source.current) source.current.open = true; text.current?.focus(); }
      text.current?.setSelectionRange(want.from, want.to);
      return;
    }
    const input = inputs.current.get(want.key);
    // A field drawn as a part has its TeX out of sight.
    if (input?.hidden) { input.parentElement?.querySelector<HTMLElement>("[data-place-open]")?.focus(); return; }
    input?.focus();
    if (want.all) input?.select();
    if (want.caret !== undefined) input?.setSelectionRange(want.caret, want.caret);
  });

  // The marks are put on what FormulaHtml has just written, and the field in hand is shown in it.
  useLayoutEffect(() => {
    if (!drawing.current) return;
    tagPlaces(drawing.current, tex);
    for (const mark of drawing.current.querySelectorAll("[data-formula-place]")) {
      const spot = marked.places[Number(mark.getAttribute("data-formula-place"))];
      mark.toggleAttribute("data-active", !!spot && spot.key === into && shapes[spot.shape]?.at === active?.at && shapes[spot.shape]?.id === active?.id);
    }
  });

  /** One change of the draft; typing in the same place is one step of "undo". */
  const change = (next: Draft, step = "") => {
    if (step === "" || step !== lastStep.current) setPast((all) => [...all.slice(1 - MAX_UNDO), draft]);
    lastStep.current = step;
    setDraft(next);
    setRefused(false);
    setPicture(false);
  };
  const rebuild = (shape: FoundShape, opts: ShapeOptions, values: Record<string, string>): Draft => {
    const built = buildShape(shape.id, opts, values, shape.open);
    const spans = Object.fromEntries(Object.entries(built.spans).map(([key, [a, b]]) => [key, [a + shape.at, b + shape.at] as [number, number]]));
    return {
      tex: tex.slice(0, shape.at) + built.tex + tex.slice(shape.end),
      active: { ...shape, opts, values, spans, end: shape.at + built.tex.length },
    };
  };
  const setField = (key: string, value: string) => {
    if (active) change(rebuild(active, active.opts, { ...active.values, [key]: value }), `${active.at}:${active.id}:${key}`);
  };
  const setOptions = (opts: ShapeOptions) => {
    if (!active) return;
    if (into && !shapeKeys(active.id, opts).includes(into)) aim(null);
    change(rebuild(active, opts, active.values));
  };
  /** After typing in the text the shown part is read again, or closed when it is no longer there. */
  const setText = (next: string) => {
    const grown = next.length - tex.length;
    const same = active && findShapes(next).find((s) => s.id === active.id && (s.at === active.at || s.end === active.end + grown));
    change({ tex: next, active: same ? { ...same, values: { ...active.values, ...same.values } } : null }, "text");
  };

  const firstPlace = (shape: FoundShape) => {
    const keys = shapeKeys(shape.id, shape.opts);
    return keys.find((k) => !shape.values[k]?.trim() && !shape.open?.includes(k)) ?? keys[0] ?? null;
  };
  const focusPlace = (shape: FoundShape, all = false) => {
    const key = firstPlace(shape);
    aim(key);
    if (key) focus.current = { on: "field", key, all };
  };
  const openShape = (shape: FoundShape) => { focusPlace(shape); setDraft({ tex, active: shape }); };

  const enterField = (shape: FoundShape, key: string) => {
    aim(key);
    focus.current = { on: "field", key, all: true };
    setDraft({ tex, active: active?.at === shape.at && active.id === shape.id ? active : shape });
  };
  const onDrawingClick = (event: MouseEvent<HTMLDivElement>) => {
    const spot = marked.places[Number((event.target as Element).closest("[data-formula-place]")?.getAttribute("data-formula-place") ?? -1)];
    if (spot && shapes[spot.shape]) enterField(shapes[spot.shape]!, spot.key);
  };
  /** From the drawing by keyboard: the first blank, else the first field. */
  const onDrawingKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const spot = marked.places.find(({ shape, key }) => !shapes[shape]?.values[key]?.trim()) ?? marked.places[0];
    if (event.key !== "Enter" || !spot) return;
    event.preventDefault();
    enterField(shapes[spot.shape]!, spot.key);
  };
  const onFieldFocus = (key: string) => {
    aim(key);
    if (!active) return;
    const name = (t.fields[active.id]?.[key] ?? t.countedField(active.id, key)).label.toLocaleLowerCase();
    setWhere(active.values[key]?.trim() ? name : `${name}, ${t.emptyPlace}`);
  };
  /** The fields of the shown part that hold a part of their own. */
  const nested: Record<string, NestedPart> = {};
  for (const [key, [from, to]] of Object.entries(active?.spans ?? {})) {
    const inner = shapes.find((s) => s.at >= from && s.end <= to && !(s.at === active!.at && s.id === active!.id));
    const drawn = inner && renderTex(drawable(active!.values[key] ?? ""), false, undefined, macros);
    if (inner && drawn?.ok) nested[key] = { html: stretchBars(drawn.html), name: t.shapeNames[inner.id].toLocaleLowerCase(), open: () => openShape(inner) };
  }
  /** In a field, Tab goes on to the next blank and Escape back to the formula. */
  const onFieldsKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.target instanceof HTMLInputElement) || !event.target.dataset.place) return;
    const span = active?.spans[event.target.dataset.place];
    const next = span ? nextHole(tex, span[1]) : -1;
    if (event.key === "Escape" && typed) drawing.current?.focus();
    // The only blank being the one in hand, Tab stays what it always is.
    else if (event.key === "Tab" && !event.shiftKey && next !== -1 && !(next >= span![0] && next < span![1])) goToBlank();
    else return;
    event.preventDefault();
    // The shared Dialog would otherwise move the focus or close.
    event.stopPropagation();
  };
  /** Puts `piece` where the student last was: in the field, or in the whole text. */
  const insert = (piece: string, what: "shape" | "sign" | "ready") => {
    const key = active && target.current && inputs.current.has(target.current) ? target.current : null;
    const el = key ? inputs.current.get(key)! : text.current;
    const old = key ? active!.values[key] ?? "" : tex;
    // Where the field's text is out of sight there is no caret to go by: the piece goes at its end.
    const from = Math.min((el?.hidden ? null : el?.selectionStart) ?? old.length, old.length);
    let to = Math.max(from, Math.min((el?.hidden ? null : el?.selectionEnd) ?? old.length, old.length));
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
    aim(null);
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
      aim(key);
      focus.current = { on: "field", key };
      setDraft({ tex, active: shape });
    } else {
      aim(null);
      focus.current = { on: "text", from: at, to: at + 1 };
      setDraft({ tex, active: null });
    }
  };
  const undo = () => {
    const last = past.at(-1);
    if (!last) return;
    setPast(past.slice(0, -1));
    lastStep.current = "";
    // What is added next still goes into the part that is shown.
    const same = into && last.active?.id === active?.id && last.active?.at === active?.at && last.active && shapeKeys(last.active.id, last.active.opts).includes(into);
    aim(same ? into : last.active ? firstPlace(last.active) : null);
    // With the last step the button goes off or away and would drop the focus.
    if (past.length === 1) land(last);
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
    <Dialog open={open} sheet wide initialFocus={firstTab} title={title} onClose={onClose} closeLabel={t.close} error={message}
      actions={<>
        <button type="button" className={ogl.quiet} onClick={onClose}>{t.cancel}</button>
        <button type="button" className={ogl.primary} disabled={!canConfirm} aria-describedby={holes ? blanksId : undefined} onClick={confirm}><OglIcon name="Check" size={16} />{t.confirm}</button>
      </>}>
      <div className={styles.stage}>
        <div ref={drawing} className={`${styles.math} ${styles.preview}`} role="group" aria-label={t.previewLabel} data-ok={preview.ok ? "" : undefined}
          tabIndex={marked.places.length ? 0 : -1} onClick={onDrawingClick} onKeyDown={onDrawingKey}>
          {typed && limit.reason !== "too-long"
            ? <FormulaHtml html={stretchBars(marked.html)} />
            : <span className={styles.empty}>{t.previewEmpty}</span>}
        </div>
        <BalanceNote tex={tex} t={t} className={ogl.note} />
        {hint && <p className={ogl.note} role="status" data-formula-dimensions="">{t.dimensions[hint]}</p>}
        <div className={styles.bar} data-empty={typed || past.length ? undefined : ""}>
          <span id={blanksId} role="status">{hasHoles(tex) ? t.blanks(holes) : ""}</span>
          {holes ? (
            <button type="button" className={ogl.quiet} onMouseDown={(event) => event.preventDefault()} onClick={goToBlank}>{t.nextBlank}</button>
          ) : null}
          {typed || past.length ? <span className={styles.edits}>
            <button type="button" className={ogl.quiet} disabled={past.length === 0} onClick={undo}>{t.undo}</button>
            <button type="button" className={ogl.quiet} disabled={!typed}
              onClick={() => { aim(null); focus.current = { on: "tab" }; change({ tex: "", active: null }); }}>{t.clear}</button>
          </span> : null}
        </div>
      </div>

      <span className={styles.hidden} aria-live="polite" data-formula-where="">{where}</span>
      {active ? (
        <div onKeyDown={onFieldsKey}><FormulaShapePanel key={`${active.at}-${active.id}`} id={active.id} opts={active.opts} values={active.values} nested={nested} t={t}
          inputRef={(key, element) => { if (element) inputs.current.set(key, element); else inputs.current.delete(key); }}
          onField={setField} onFocusField={onFieldFocus} onOptions={setOptions} onContinue={continueAfter} /></div>
      ) : null}

      {/* Under the fields: above them the drawing that stays in place would cover it. */}
      {shapes.length > 1 || (shapes.length === 1 && !active) ? (
        <div ref={parts} className={styles.parts} role="group" aria-label={t.parts}>
          <span className={styles.label}>{t.parts}</span>
          {shapes.map((shape, i) => (
            <button key={`${shape.at}-${shape.id}`} type="button" aria-pressed={active?.at === shape.at && active.id === shape.id} onClick={() => openShape(shape)}>
              {i + 1}. {t.shapeNames[shape.id].toLocaleLowerCase()}
            </button>
          ))}
        </div>
      ) : null}

      <FormulaGallery tab={tab} t={t} into={typed ? aimed ? t.intoField(aimed.label) : t.intoFormula : undefined}
        tabRef={(element) => { if (element) firstTab.current = element; }} onTab={setTab} onShape={insertShape}
        onText={(piece) => insert(piece, "sign")} onReady={(piece) => insert(piece, "ready")} />

      <details ref={source} className={styles.source}>
        <summary>{t.source}</summary>
        <label className={ogl.field}><span>{t.field}</span>
          <textarea ref={text} data-work-text=""
            onPaste={(event) => { if (isPicturePaste(event.clipboardData)) { event.preventDefault(); setPicture(true); } }} value={tex} rows={2} spellCheck={false} placeholder={t.placeholder} onFocus={() => aim(null)}
            onChange={(event) => setText(event.target.value)} onKeyDown={onTextKey} /></label>
        <div className={styles.parts}><FormulaCopy tex={tex} display={place === "block"} t={t} macros={macros} /></div>
        <p className={ogl.note}>{t.counter(limit.length, limit.max)}. <span data-formula-word-waiting="">{t.wordWaiting}</span></p>
      </details>

      {onMacros ? <MacrosPanel macros={macros} t={t} onSave={onMacros} /> : null}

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
