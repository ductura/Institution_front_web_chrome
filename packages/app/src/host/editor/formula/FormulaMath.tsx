import { useMemo } from "react";

import styles from "./FormulaDialog.module.css";
import { FormulaHtml } from "./FormulaHtml.tsx";
import { useKatex } from "./katex.ts";
import { renderTex } from "./render.ts";
import { HOLE } from "./templates.ts";

/** A quantity with a blank is not a number yet, so its macro would show as source; draw its two parts instead.
 *  A bare % would start a TeX comment there. */
export const drawable = (tex: string): string => tex.replace(/\\SI\{([^{}]*)\}\{([^{}]*)\}/g, (all, number: string, unit: string) =>
  number.includes(HOLE) || unit.includes(HOLE) ? `{${number}}\\,\\mathrm{${unit.replace(/(?<!\\)%/g, "\\%")}}` : all);

/** KaTeX writes the bars of a determinant or an absolute value as characters that fonts do not stretch; the plain bars do. */
export const stretchBars = (html: string): string =>
  html.replace(/<mo fence="true">([∣∥])<\/mo>/g, (_, bar: string) => `<mo fence="true" stretchy="true">${bar === "∣" ? "|" : "‖"}</mo>`);

/** A small drawing of a shape or a ready formula; its name stands beside it, so it is hidden from screen readers. */
export function FormulaMath({ tex }: { tex: string }) {
  const drawing = useKatex();
  const html = useMemo(() => (drawing === "ready" ? stretchBars(renderTex(drawable(tex), true).html) : ""), [drawing, tex]);
  return <FormulaHtml className={`${styles.math} ${styles.drawing}`} aria-hidden="true" html={html} />;
}
