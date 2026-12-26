import { FormulaHtml } from "../../editor/formula/FormulaHtml.tsx";
import { renderTex } from "../../editor/formula/render.ts";
import { v4ViewMessages as text } from "./messages.hr";

export function Formula({ tex, display, itemId }: { tex: string; display: boolean; itemId?: string }) {
  const item = itemId ? { "data-studio-item": itemId, "data-kind": "formula", "data-caption": tex } : {};
  const out = renderTex(tex, display);
  if (out.html === "") return <code {...item}>{tex}</code>;
  const body = <FormulaHtml html={out.html} />;
  if (out.ok) // No role/aria-label on the wrapper: it would hide the MathML that KaTeX writes for screen readers.
  return display ? <div {...item}>{body}</div> : body;
  return (
    <span data-invalid="true" {...item}>
      <code>{tex}</code> <small role="note">{text.formulaInvalid}</small>
    </span>
  );
}
