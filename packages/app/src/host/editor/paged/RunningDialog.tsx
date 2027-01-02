"use client";

// ED-POB-123, ED-FAK-09: "Postavke odjeljka" for the section that starts at a heading. Writes `heading.section`, one step to undo.
import type { Editor } from "@tiptap/core";
import { useState } from "react";

import { OglButton, OglCheck, OglField, OglFoot, OglModal } from "@/components/editor/ogl-modal/OglModal";
import type { DocumentSection } from "../../../../../editor-core/src/document/document/section-v5";
import { pagedHr } from "./messages.hr";
import { formOf, PLACES, sectionFrom, setPlace, VARIANTS, type Form, type NumberingChoice, type OrientationChoice, type PlaceChoice, type Running, type Variant } from "./running-form";
import styles from "./RunningDialog.module.css";

const t = pagedHr.running;
const CHOICES: readonly PlaceChoice[] = ["", "chapter", "page", "pageOf", "text"];
const NUMBERINGS: readonly NumberingChoice[] = ["", "decimal", "lowerRoman", "upperRoman"];
const ORIENTATIONS: readonly OrientationChoice[] = ["", "portrait", "landscape"];

type Heading = { readonly pos: number; readonly title: string; readonly section: DocumentSection | null };

function headingsOf(editor: Editor) {
  const out: Heading[] = [];
  editor.state.doc.forEach((node, pos) => {
    if (node.type.name === "heading") out.push({ pos, title: node.textContent.trim() || t.untitled, section: (node.attrs.section as DocumentSection | null) ?? null });
  });
  return out;
}

function RunningFields({ name, running, change }: { name: "headers" | "footers"; running: Running; change: (next: Running) => void }) {
  const shown = VARIANTS.filter((variant) => variant === "default" || running[variant]);
  const line = (variant: Variant) => (
    <fieldset key={variant} className={styles.line}>
      <legend>{t.variants[variant]}</legend>
      {PLACES.map((place, i) => {
        const value = running.lines[variant][i]!;
        return (
          <OglField key={place} name={t.places[place]}>
            <select value={value.choice} onChange={(e) => change(setPlace(running, variant, i, { choice: e.target.value as PlaceChoice }))}>
              {[...CHOICES, ...(value.kept ? ["kept" as const] : [])].map((choice) => <option key={choice} value={choice}>{t.choices[choice]}</option>)}
            </select>
            {value.choice === "text" && <input value={value.text} maxLength={200} aria-label={`${t[name]}: ${t.variants[variant]}, ${t.places[place]}, ${t.choices.text}`}
              onChange={(e) => change(setPlace(running, variant, i, { text: e.target.value }))} />}
          </OglField>
        );
      })}
    </fieldset>
  );
  return (
    <section className={styles.block}>
      <OglCheck label={t.own[name]} checked={running.own} onChange={() => change({ ...running, own: !running.own })} />
      {running.own && <>
        <OglCheck label={t.first} checked={running.first} onChange={() => change({ ...running, first: !running.first })} />
        <OglCheck label={t.even} checked={running.even} onChange={() => change({ ...running, even: !running.even })} />
        {shown.map(line)}
      </>}
    </section>
  );
}

export function RunningDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [headings] = useState(() => headingsOf(editor));
  // The section the caret stands in starts at the last heading before it.
  const [pos, setPos] = useState(() => (headings.filter((h) => h.pos <= editor.state.selection.from).at(-1) ?? headings[0])?.pos);
  const heading = headings.find((h) => h.pos === pos);
  const [form, setForm] = useState<Form>(() => formOf(heading?.section ?? null));
  const [error, setError] = useState("");

  const save = () => {
    const node = pos === undefined ? null : editor.state.doc.nodeAt(pos);
    if (pos === undefined || node?.type.name !== "heading" || !editor.isEditable) return setError(t.stale);
    const section = sectionFrom((node.attrs.section as DocumentSection | null) ?? null, form);
    if (section === undefined) return setError(t.invalid);
    editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, section }));
    onClose();
  };

  return (
    <OglModal title={t.title} onClose={onClose} error={error}>
      {!heading ? <p>{t.needsHeading}</p> : <>
        <OglField name={t.from}>
          <select value={pos} onChange={(e) => {
            const next = Number(e.target.value);
            setPos(next);
            setForm(formOf(headings.find((h) => h.pos === next)?.section ?? null));
            setError("");
          }}>
            {headings.map((h) => <option key={h.pos} value={h.pos}>{h.title}</option>)}
          </select>
        </OglField>
        <p className={styles.note}>{t.note}</p>
        <RunningFields name="headers" running={form.headers} change={(headers) => setForm({ ...form, headers })} />
        <RunningFields name="footers" running={form.footers} change={(footers) => setForm({ ...form, footers })} />
        <OglField name={t.numbering}>
          <select value={form.numbering} onChange={(e) => setForm({ ...form, numbering: e.target.value as NumberingChoice })}>
            {NUMBERINGS.map((value) => <option key={value} value={value}>{t.numberings[value]}</option>)}
          </select>
        </OglField>
        <OglField name={t.start}>
          <input inputMode="numeric" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />
        </OglField>
        <OglField name={t.orientation}>
          <select value={form.orientation} onChange={(e) => setForm({ ...form, orientation: e.target.value as OrientationChoice })}>
            {ORIENTATIONS.map((value) => <option key={value} value={value}>{t.orientations[value]}</option>)}
          </select>
        </OglField>
        {form.orientation === "landscape" && <p className={styles.note}>{t.landscapeNote}</p>}
        <OglField name={t.gutter}>
          <input inputMode="decimal" value={form.gutter} onChange={(e) => setForm({ ...form, gutter: e.target.value })} />
        </OglField>
      </>}
      <OglFoot>
        <OglButton kind="quiet" onClick={onClose}>{t.cancel}</OglButton>
        {heading && <OglButton kind="primary" onClick={save}>{t.save}</OglButton>}
      </OglFoot>
    </OglModal>
  );
}
