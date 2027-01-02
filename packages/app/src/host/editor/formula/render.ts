/**
 * Local formula rendering for the host (KaTeX, bundled: no CDN, no network). Output is KaTeX HTML plus MathML for
 * screen readers. `trust` stays off, so `\href`, `\url` and `\includegraphics`
 * are refused; `throwOnError` is off for the fallback so a half-typed formula
 * shows its source instead of throwing. Inputs over the v4 schema limits are
 * refused before KaTeX sees them.
 *
 * The stylesheet and fonts come from the katex package (relative font URLs only); paint.ts loads them.
 */

import { documentLimit, isTexTooLarge, measureExpansion } from "../../../../../../src/components/editor/rich/blocks/katex-bound.ts";
import { subNumbered } from "./align.ts";
import { katexNow, katexState, loadKatex } from "./katex.ts";
import { checkFormulaLimit, type FormulaKind } from "./limits.ts";
import { katexMacros, macrosOf, NO_MACROS, type Macros } from "./macros.ts";
import { normalizeUnits } from "./units.ts";

/** `html` is empty while the library is not there; katex.ts says why. */
export type RenderedTex = { html: string; ok: boolean; tooLarge?: true };

const optionsFor = (display: boolean, trust: () => boolean, macros: Macros) => ({
  macros: katexMacros(macros) as Record<string, string>,
  displayMode: display, trust, strict: "ignore", output: "htmlAndMathml", maxSize: 20, maxExpand: 500,
  // A window that previews a formula names a colour readable on its ground; the sheet keeps KaTeX's own.
  errorColor: "var(--formula-error, #cc0000)",
}) as const;

/** Full cost of a formula by kind and source, so that a work is counted without drawing it all again. */
const costs = new Map<string, number>();

/**
 * Which of a work's formulas, given in document order, no longer fit in the bound for a whole work; those
 * are shown as their source. All false while the library is not there, since nothing is drawn then.
 */
export function formulasPastBudget(formulas: readonly { tex: string; display: boolean }[], macros = NO_MACROS): boolean[] {
  const katex = katexNow();
  let room = documentLimit();
  const defined = macros.length > 0 ? JSON.stringify(macros) : "";
  return formulas.map(({ tex, display }) => {
    const source = tex.trim();
    if (!katex || source === "" || !checkFormulaLimit(source, display ? "block" : "inline").ok) return false;
    const measure = (within: number) => measureExpansion(within, () => {
      katex.renderToString(normalizeUnits(display ? subNumbered(source, undefined) : source), { ...optionsFor(display, () => false, macros), throwOnError: true });
    });
    const key = (display ? "b" : "i") + source + defined;
    let cost = costs.get(key);
    if (cost === undefined) {
      if (costs.size > 5_000) costs.clear();
      costs.set(key, (cost = measure(Infinity)));
    }
    const past = cost > room;
    room -= past ? measure(room) : cost;
    return past;
  });
}

/** The formulas of a document that are past its bound, found by walking it in reading order. */
export function pastBudgetNodes(document: unknown, macros = macrosOf(document)): Set<object> {
  const found: { node: object; tex: string; display: boolean }[] = [];
  const walk = (value: unknown) => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!value || typeof value !== "object") return;
    const { type, tex } = value as { type?: unknown; tex?: unknown };
    if ((type === "formula" || type === "inlineFormula") && typeof tex === "string") {
      found.push({ node: value, tex, display: type === "formula" });
    } else Object.values(value).forEach(walk);
  };
  walk(document);
  const past = formulasPastBudget(found, macros);
  return new Set(found.filter((_, i) => past[i]).map(({ node }) => node));
}

/** `number`: the formula's own number, which the letters of an aligned formula's rows follow. */
export function renderTex(tex: string, display: boolean, number?: string, macros = NO_MACROS): RenderedTex {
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
  const options = optionsFor(display, () => { refused = true; return false; }, macros);
  const drawn = normalizeUnits(display ? subNumbered(source, number) : source);
  try {
    const html = katex.renderToString(drawn, { ...options, throwOnError: true });
    return { html, ok: !refused };
  } catch (error) {
    // Shown as its source with a note; drawing it again would only repeat the work.
    if (isTexTooLarge(error)) return { html: "", ok: false, tooLarge: true };
    try {
      return { html: katex.renderToString(drawn, { ...options, macros: katexMacros(macros) as Record<string, string>, throwOnError: false }), ok: false };
    } catch {
      return { html: "", ok: false };
    }
  }
}
