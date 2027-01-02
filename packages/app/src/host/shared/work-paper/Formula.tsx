import { useContext } from "react";

import { isSubNumbered } from "../../editor/formula/align.ts";
import { FormulaHtml } from "../../editor/formula/FormulaHtml.tsx";
import { useKatex } from "../../editor/formula/katex.ts";
import { WorkMacros } from "../../editor/formula/macros.ts";
import { renderTex } from "../../editor/formula/render.ts";
import { v4ViewMessages as text } from "./messages.hr";
import { PastBudget } from "./past-budget";

export function Formula({ tex, display, itemId, number, node }: {
  tex: string; display: boolean; itemId?: string;
  /** The formula's node in the shown work, by which the bound for a whole work finds it. */
  node?: object | undefined;
  /** A block formula's number (`equationNumbers`), drawn at the right edge as on the student's sheet. */
  number?: string | undefined;
}) {
  const item = {
    ...(itemId ? { "data-studio-item": itemId, "data-kind": "formula", "data-caption": tex } : {}),
    ...(number ? { "data-sheet-formula": "", "data-number": number, ...(isSubNumbered(tex) ? { "data-subnumbered": "" } : {}) } : {}),
  };
  // KaTeX loads on demand; a formula that appears after the reader opened draws itself once it is here.
  useKatex();
  const past = useContext(PastBudget);
  const macros = useContext(WorkMacros);
  const over = node !== undefined && past.has(node);
  const out: ReturnType<typeof renderTex> = over ? { html: "", ok: false, tooLarge: true } : renderTex(tex, display, number, macros);
  if (out.tooLarge) {
    const Tag = number ? "div" : "span";
    return <Tag {...item}><code>{tex}</code> <small role="note">{over ? text.formulaPastBudget : text.formulaTooLarge}</small></Tag>;
  }
  if (out.html === "") return number ? <div {...item}><code>{tex}</code></div> : <code {...item}>{tex}</code>;
  const body = <FormulaHtml html={out.html} />;
  if (out.ok) // No role/aria-label on the wrapper: it would hide the MathML that KaTeX writes for screen readers.
  return display ? <div {...item}>{body}</div> : body;
  const Tag = number ? "div" : "span";
  return (
    <Tag data-invalid="true" {...item}>
      <code>{tex}</code> <small role="note">{text.formulaInvalid}</small>
    </Tag>
  );
}
