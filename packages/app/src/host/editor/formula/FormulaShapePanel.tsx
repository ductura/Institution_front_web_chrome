"use client";

/** The part of a formula being filled in: its named places and what can be set about it. */
import { useId, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from "react";

import ogl from "../shell/ogl-dialog.module.css";
import { COMMON_UNITS } from "./catalogue.ts";
import styles from "./FormulaDialog.module.css";
import { FormulaHtml } from "./FormulaHtml.tsx";
import type { FormulaDialogText } from "./messages.hr.ts";
import {
  ACCENTS, ARROWS, BRACKETS, FUNCTIONS, MATRIX_ENVS, MAX_SIDE, MAX_STEPS, shapeKeys, type ShapeId, type ShapeOptions, type ShapeValues,
} from "./shapes.ts";

/** A field that holds another part: it is shown drawn, and opens that part. */
export type NestedPart = { html: string; name: string; open: () => void };

export type FormulaShapePanelProps = {
  id: ShapeId;
  opts: ShapeOptions;
  values: ShapeValues;
  nested: Partial<Record<string, NestedPart>>;
  t: FormulaDialogText;
  inputRef: (key: string, element: HTMLInputElement | null) => void;
  onField: (key: string, value: string) => void;
  onFocusField: (key: string) => void;
  onOptions: (opts: ShapeOptions) => void;
  onContinue: () => void;
};

const CHOICES: Partial<Record<ShapeId, { option: string; values: readonly string[]; label: "kind" | "arrow" }>> = {
  brackets: { option: "kind", values: Object.keys(BRACKETS), label: "kind" },
  accent: { option: "kind", values: ACCENTS, label: "kind" },
  func: { option: "fn", values: FUNCTIONS, label: "kind" },
  sum: { option: "kind", values: ["sum", "prod"], label: "kind" },
  integral: { option: "kind", values: ["int", "iint", "iiint", "oint"], label: "kind" },
  matrix: { option: "env", values: MATRIX_ENVS, label: "kind" },
  reaction: { option: "arrow", values: ARROWS, label: "arrow" },
};
const SWITCHES: Partial<Record<ShapeId, readonly ("degree" | "sup" | "sub" | "partial" | "limits" | "conditions" | "numbers" | "over" | "text")[]>> = {
  root: ["degree"], script: ["sup", "sub"], derivative: ["partial"], sum: ["limits"], integral: ["limits"], cases: ["conditions"], aligned: ["text"],
  calculation: ["numbers"], reaction: ["over"],
};

export function FormulaShapePanel({ id, opts, values, nested, t, inputRef, onField, onFocusField, onOptions, onContinue }: FormulaShapePanelProps) {
  const keys = shapeKeys(id, opts);
  const ids = useId();
  // Fields whose TeX is in sight; one that has had the focus stays so, or typing a part would hide it.
  const [written, setWritten] = useState<ReadonlySet<string>>(new Set());
  const write = (key: string) => setWritten((all) => all.has(key) ? all : new Set(all).add(key));
  const set = (option: string, value: string | number | boolean) => onOptions({ ...opts, [option]: value });
  const choice = CHOICES[id];
  const matrix = id === "matrix";

  const onEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const inputs = Array.from(event.currentTarget.closest("[data-shape-fields]")?.querySelectorAll<HTMLInputElement>("input:not([hidden])") ?? []);
    inputs[inputs.indexOf(event.currentTarget) + 1]?.focus();
  };
  const stepper = (option: "rows" | "cols" | "order", label: string, min: number, max: number): ReactNode => {
    const now = Number(opts[option]);
    // Not `disabled` at the end of the range: that would drop the focus from the button just pressed.
    const to = (next: number) => { if (next >= min && next <= max) set(option, next); };
    return (
      <span className={styles.stepper} role="group" aria-label={label}>
        <span>{label}</span>
        <button type="button" aria-label={t.controls.fewer(label)} aria-disabled={now <= min || undefined} onClick={() => to(now - 1)}>−</button>
        <output aria-live="polite">{now}</output>
        <button type="button" aria-label={t.controls.more(label)} aria-disabled={now >= max || undefined} onClick={() => to(now + 1)}>+</button>
      </span>
    );
  };

  return (
    <section className={styles.panel} aria-label={t.shapeNames[id]} data-formula-shape={id}>
      <div className={styles.panelHead}>
        <h3 className={ogl.group}>{t.shapeNames[id]}</h3>
        <button type="button" className={ogl.quiet} onClick={onContinue}>{t.continueAfter}</button>
      </div>
      <div className={matrix ? styles.cells : styles.fields} data-shape-fields="" data-cols={matrix ? Number(opts.cols) : id === "cases" && opts.conditions || id === "aligned" && !opts.text ? 2 : undefined}>
        {keys.map((key) => {
          const text = t.fields[id]?.[key] ?? t.countedField(id, key);
          const part = nested[key];
          return (
            <div key={key} className={ogl.field}>
              <span className={matrix ? styles.hidden : undefined}><label htmlFor={ids + key}>{text.label}</label></span>
              {part ? (
                <div className={styles.nested}>
                  <button type="button" data-place-open={key} className={`${styles.math} ${styles.drawn}`} aria-label={t.openNested(text.label, part.name)} onClick={part.open}>
                    <FormulaHtml html={part.html} />
                  </button>
                  <button type="button" className={styles.texToggle} aria-expanded={written.has(key)} aria-controls={ids + key} aria-label={t.texOf(text.label)}
                    onClick={() => setWritten((all) => { const next = new Set(all); if (!next.delete(key)) next.add(key); return next; })}>TeX</button>
                </div>
              ) : null}
              <input id={ids + key} ref={(element) => inputRef(key, element)} data-work-text="" type="text" value={values[key] ?? ""} data-place={key} spellCheck={false}
                hidden={!!part && !written.has(key)} autoComplete="off" autoCapitalize="off" placeholder={text.example} onKeyDown={onEnter}
                onFocus={() => { write(key); onFocusField(key); }}
                onChange={(event: ChangeEvent<HTMLInputElement>) => onField(key, event.target.value)} />
            </div>
          );
        })}
      </div>
      {id === "quantity" ? (
        <div className={styles.units} role="group" aria-label={t.units}>
          <span className={styles.label}>{t.units}</span>
          {COMMON_UNITS.map((unit) => (
            <button key={unit} type="button" className={styles.unit} aria-pressed={values.unit === unit} onClick={() => onField("unit", unit)}>
              {unit.replace("^2", "²")}
            </button>
          ))}
        </div>
      ) : null}
      <div className={styles.controls}>
        {choice ? (
          <label className={styles.choice}><span>{t.controls[choice.label]}</span>
            <select value={String(opts[choice.option])} onChange={(event) => set(choice.option, event.target.value)}>
              {choice.values.map((value) => <option key={value} value={value}>{t.choices[value]}</option>)}
            </select>
          </label>
        ) : null}
        {matrix || id === "cases" || id === "aligned" ? stepper("rows", t.controls.rows, 1, MAX_SIDE) : null}
        {matrix ? stepper("cols", t.controls.cols, 1, MAX_SIDE) : null}
        {id === "calculation" ? stepper("rows", t.controls.steps, 1, MAX_STEPS) : null}
        {id === "derivative" ? stepper("order", t.controls.order, 1, 3) : null}
        {opts.bare ? null : SWITCHES[id]?.map((option) => {
          // A power without its power and index would be nothing: the last one stays on.
          const last = id === "script" && !!opts[option] && !(opts.sup && opts.sub);
          return (
            <label key={option} className={styles.switch}>
              <input type="checkbox" checked={!!opts[option]} disabled={last} onChange={(event) => set(option, event.target.checked)} />
              <span>{t.controls[option]}</span>
            </label>
          );
        })}
      </div>
    </section>
  );
}
