import { useEffect, useState } from "react";

import styles from "./FormulaDrawing.module.css";

/** A formula beside its number in a list of places. The number names it, so the drawing is hidden from screen readers. */
export function FormulaDrawing({ tex }: { tex: string }) {
  const [math, setMath] = useState("");
  useEffect(() => {
    let live = true;
    // KaTeX is loaded only once a list holds a formula; without it the number stands alone.
    void import("../rich/blocks/katex-render").then(({ renderTex }) => {
      const { html, ok } = renderTex(tex, false);
      // Only the MathML: KaTeX's HTML drawing needs inline styles, which the page's policy refuses.
      if (live) setMath(ok ? /<math[\s\S]*<\/math>/u.exec(html)?.[0] ?? "" : "");
    }, () => undefined);
    return () => { live = false; };
  }, [tex]);
  // KaTeX output with trust off (katex-render.ts).
  return math ? <span className={styles.drawing} aria-hidden="true" dangerouslySetInnerHTML={{ __html: math }} /> : null;
}
