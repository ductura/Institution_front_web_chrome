// ED-POB-44: the macros of the work, changed beside the formula that uses them. Closed until it is needed.
import { useState } from "react";

import type { ValidationError } from "../../../../../editor-core/src/document/document/validate";
import { validateFormulaMacros } from "../../../../../editor-core/src/document/document/validate-macros-v5";
import ogl from "../shell/ogl-dialog.module.css";
import styles from "./FormulaDialog.module.css";
import type { Macros } from "./macros.ts";
import type { FormulaDialogText } from "./messages.hr.ts";

type Row = { name: string; args: string; body: string };
const rowsOf = (macros: Macros): Row[] => macros.map(({ name, args, body }) => ({ name, args: String(args), body }));

export function MacrosPanel({ macros, t, onSave }: { macros: Macros; t: FormulaDialogText; onSave: (macros: Macros) => boolean }) {
  const [rows, setRows] = useState(() => rowsOf(macros));
  const [said, setSaid] = useState("");
  const change = (next: Row[]) => { setSaid(""); setRows(next); };
  const save = () => {
    // A row left wholly empty is not a macro.
    // The number said is the one the student sees, so it is kept from before the empty rows are left out.
    const filled = rows.map((row, i) => ({ row, number: i + 1 })).filter(({ row }) => row.name.trim() || row.body.trim());
    const list = filled.map(({ row }) => ({ name: row.name.trim(), args: Number(row.args || 0), body: row.body }));
    const errors: ValidationError[] = [];
    const checked = list.length === 0 ? [] : validateFormulaMacros(list, "", errors);
    if (!checked) {
      const [, index = "0", field = "body"] = /^\[(\d+)\]\.(\w+)/.exec(errors[0]?.path ?? "") ?? [];
      const at = Number(index);
      const same = field === "name" && list.slice(0, at).some((other) => other.name === list[at]!.name);
      setSaid(t.macroRefused(filled[at]?.number ?? 1, same ? "same" : field === "name" || field === "args" ? field : "body"));
      return;
    }
    setSaid(onSave(checked) ? t.macrosSaved : t.refused);
  };
  const field = (i: number, key: keyof Row, label: string, extra?: object) => (
    <label className={ogl.field}><span>{label}</span>
      <input data-work-text="" spellCheck={false} value={rows[i]![key]} {...extra}
        onChange={(event) => change(rows.map((row, at) => (at === i ? { ...row, [key]: event.target.value } : row)))} /></label>
  );
  return (
    <details className={styles.source} data-formula-macros="">
      <summary>{t.macros}</summary>
      <p className={ogl.note}>{t.macrosHint}</p>
      {rows.map((_, i) => (
        <fieldset key={i} className={styles.place}>
          <legend className={styles.label}>{t.macro(i + 1)}</legend>
          {field(i, "name", t.macroName, { placeholder: "\\R" })}
          {field(i, "args", t.macroArgs, { type: "number", min: 0, max: 9 })}
          {field(i, "body", t.macroBody, { placeholder: "\\mathbb{R}" })}
          <button type="button" className={ogl.quiet} onClick={() => change(rows.filter((_, at) => at !== i))}>{t.macroRemove(i + 1)}</button>
        </fieldset>
      ))}
      <div className={styles.parts}>
        <button type="button" className={ogl.quiet} onClick={() => change([...rows, { name: "", args: "0", body: "" }])}>{t.macroAdd}</button>
        <button type="button" className={ogl.quiet} onClick={save}>{t.macrosSave}</button>
        <span role="status">{said}</span>
      </div>
    </details>
  );
}
