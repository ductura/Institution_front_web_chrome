// ED-POB-44: "Kopiraj LaTeX" and "Kopiraj MathML", with what happened said beside them.
import { useState } from "react";

import { copyText, mathmlOf } from "./copy.ts";
import type { FormulaDialogText } from "./messages.hr.ts";

export function FormulaCopy({ tex, display, t, className }: { tex: string; display: boolean; t: FormulaDialogText; className?: string }) {
  const [said, setSaid] = useState("");
  const mathml = mathmlOf(tex, display);
  const copy = async (text: string) => setSaid((await copyText(text)) ? t.copied : t.copyFailed);
  return (
    <>
      <button type="button" className={className} disabled={!tex.trim()} onClick={() => void copy(tex.trim())}>{t.copyLatex}</button>
      <button type="button" className={className} disabled={!mathml} onClick={() => void copy(mathml!)}>{t.copyMathml}</button>
      <span role="status">{said}</span>
    </>
  );
}
