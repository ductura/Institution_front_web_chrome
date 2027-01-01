/**
 * Local formula rendering for the host (KaTeX, bundled: no CDN, no network). Output is KaTeX HTML plus MathML for
 * screen readers. `trust` stays off, so `\href`, `\url` and `\includegraphics`
 * are refused; `throwOnError` is off for the fallback so a half-typed formula
 * shows its source instead of throwing. Inputs over the v4 schema limits are
 * refused before KaTeX sees them.
 *
 * The stylesheet and fonts come from the katex package (relative font URLs only); paint.ts loads them.
 */

import { isTexTooLarge } from "../../../../../../src/components/editor/rich/blocks/katex-bound.ts";
import { subNumbered } from "./align.ts";
import { katexNow, katexState, loadKatex } from "./katex.ts";
import { checkFormulaLimit, type FormulaKind } from "./limits.ts";
import { normalizeUnits } from "./units.ts";

/** `html` is empty while the library is not there; katex.ts says why. */
export type RenderedTex = { html: string; ok: boolean; tooLarge?: true };

/** `number`: the formula's own number, which the letters of an aligned formula's rows follow. */
export function renderTex(tex: string, display: boolean, number?: string): RenderedTex {
  const source = tex.trim();
  if (source === "") return { html: "", ok: false };
  const kind: FormulaKind = display ? "block" : "inline";
  if (!checkFormulaLimit(source, kind).ok) return { html: "", ok: false };
  const katex = katexNow();
  if (!katex) {
    // A failed load is not retried from here: a drawing that repaints on failure would loop.
    if (katexState() === "idle") void loadKatex();
    return { html: "", ok: false };
  }
  // trust stays off; the callback only records that an untrusted command
  // (\href, \url, \includegraphics, ...) was attempted, because KaTeX
  // renders it as plain error-coloured text instead of throwing.
  let refused = false;
  const options = {
    displayMode: display, trust: () => { refused = true; return false; },
    strict: "ignore", output: "htmlAndMathml", maxSize: 20, maxExpand: 500,
    // A window that previews a formula names a colour readable on its ground; the sheet keeps KaTeX's own.
    errorColor: "var(--formula-error, #cc0000)",
  } as const;
  const drawn = normalizeUnits(display ? subNumbered(source, number) : source);
  try {
    const html = katex.renderToString(drawn, { ...options, throwOnError: true });
    return { html, ok: !refused };
  } catch (error) {
    // Shown as its source with a note; drawing it again would only repeat the work.
    if (isTexTooLarge(error)) return { html: "", ok: false, tooLarge: true };
    try {
      return { html: katex.renderToString(drawn, { ...options, throwOnError: false }), ok: false };
    } catch {
      return { html: "", ok: false };
    }
  }
}
