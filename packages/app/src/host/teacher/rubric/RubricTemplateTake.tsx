"use client";

// OC-31: a built-in template lands only in the form; saving stays the teacher's own step.
import { LinkArrow, Select } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { rubricTemplateHr as t } from "./messages.hr";
import type { Rubric } from "./rubric-model";
import { rubricTemplatesHr } from "./rubric-templates.hr";
import { RubricPreview } from "./RubricPreview";
import styles from "./rubric.module.css";

export function RubricTemplateTake({ replaces, disabled = false, onTake }: {
  /** The form already has criteria, which the template would replace. */
  replaces: boolean;
  /** Another rubric is being read into the form; its answer would overwrite the template. */
  disabled?: boolean; onTake: (rubric: Rubric) => void;
}) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  // The pressed button leaves the page with each switch, so focus moves to what took its place.
  const switched = useRef(false);
  useEffect(() => {
    if (switched.current) root.current?.querySelector<HTMLElement>(open ? "select" : "button")?.focus();
  }, [open]);
  const show = (next: boolean) => { switched.current = true; setOpen(next); };
  const template = rubricTemplatesHr.find((one) => one.id === chosen);

  if (!open) return (
    <div ref={root}>
      <button type="button" className={styles.action} disabled={disabled} onClick={() => { setChosen(""); setNote(null); show(true); }}>{t.action}<LinkArrow /></button>
      {note !== null && <p role="status" className="meta">{note}</p>}
    </div>
  );
  return (
    <div ref={root} onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); show(false); } }}>
      <Select label={t.label} placeholder={t.choose} value={chosen} onChange={(event) => setChosen(event.target.value)}
        options={rubricTemplatesHr.map((one) => ({ value: one.id, label: one.name }))} />
      {template !== undefined && <RubricPreview rubric={template.rubric} />}
      <p className="meta">{replaces ? t.replaces : t.editable}</p>
      <div className={styles.actions}>
        <button type="button" className={styles.action} disabled={template === undefined || disabled} onClick={() => {
          if (template === undefined) return;
          onTake(template.rubric);
          setNote(t.taken(template.name));
          show(false);
        }}>{t.take}<LinkArrow /></button>
        <button type="button" className={styles.action} onClick={() => show(false)}>{t.cancel}</button>
      </div>
    </div>
  );
}
