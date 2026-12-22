"use client";

import { useEffect, useState } from "react";
import { oglStyles as ogl } from "@/components/editor/ogl-dialog/parts";
import styles from "./review-typography.module.css";

// Match the sample's reading choices without touching the editor's format or export settings.
const fonts = ["Newsreader", "Georgia", "Times New Roman", "Instrument", "Arial"];
const lines = ["1.35", "1.5", "1.67", "1.85", "2"];
const storageKey = "ductura.teacher.typography.v1";
const defaults = { font: "", line: "" };

function load() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? "null");
    return { font: fonts.find(font => font === saved?.font) ?? "", line: lines.find(line => line === saved?.line) ?? "" };
  } catch {
    return defaults;
  }
}

export function useReviewTypography() {
  const [values, setValues] = useState(defaults);
  useEffect(() => { setValues(load()); }, []);

  function change(field: keyof typeof values, value: string) {
    if (value && !(field === "font" ? fonts : lines).includes(value)) return;
    const next = { ...values, [field]: value };
    setValues(next);
    try { window.localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Still usable for this visit. */ }
  }

  return {
    manuscript: {
      className: styles.text,
      "data-review-font": values.font || undefined,
      "data-review-line": values.line || undefined,
    },
    // Two .field cells of the sample's "Prikaz i čitanje" grid2 (tools.js); the dialog places them next to Sučelje and Papir.
    controls: <>
      <label className={ogl.field}><span>Pismo za čitanje</span>
        <select value={values.font} onChange={event => change("font", event.currentTarget.value)}>
          <option value="">Zadano</option>
          {fonts.map(font => <option key={font} value={font}>{font}</option>)}
        </select>
      </label>
      <label className={ogl.field}><span>Prored na zaslonu</span>
        <select value={values.line} onChange={event => change("line", event.currentTarget.value)}>
          <option value="">Zadani</option>
          {lines.map(line => <option key={line} value={line}>{line.replace(".", ",")}</option>)}
        </select>
      </label>
    </>,
  };
}
