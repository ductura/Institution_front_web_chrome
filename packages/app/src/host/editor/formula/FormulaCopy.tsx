// ED-POB-44: the LaTeX, MathML and picture buttons, with what happened said beside them.
import { useState } from "react";

import { copyPicture, copyText, mathmlOf } from "./copy.ts";
import type { Macros } from "./macros.ts";
import type { FormulaDialogText } from "./messages.hr.ts";

export function FormulaCopy({ tex, display, t, className, macros }: { tex: string; display: boolean; t: FormulaDialogText; className?: string; macros?: Macros }) {
  const [said, setSaid] = useState("");
  const mathml = mathmlOf(tex, display, macros);
  const copy = async (text: string) => setSaid((await copyText(text)) ? t.copied : t.copyFailed);
  return (
    <>
      <button type="button" className={className} disabled={!tex.trim()} onClick={() => void copy(tex.trim())}>{t.copyLatex}</button>
      <button type="button" className={className} disabled={!mathml} onClick={() => void copy(mathml!)}>{t.copyMathml}</button>
      <button type="button" className={className} disabled={!mathml}
        onClick={() => void copyPicture(tex.trim(), display, macros).then((done) => setSaid(done ? t.copied : t.copyFailed))}>{t.copyPicture}</button>
      <span role="status">{said}</span>
    </>
  );
}
