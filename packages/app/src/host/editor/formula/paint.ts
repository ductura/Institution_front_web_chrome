/**
 * KaTeX lays a formula out with style attributes. The page policy (style-src 'self') refuses those in any HTML string,
 * and in setAttribute("style") too, which is why `katex.render` is not enough: it sets the widths of roots, braces and
 * long arrows that way. Styles set through the CSSOM are allowed, so the markup carries them as data and they are applied
 * once the elements exist.
 *
 * The formula styles are loaded here and nowhere else, so the sheet, the window and the teacher draw a formula alike.
 */
import "katex/dist/katex.min.css";
import "./formula.css";

/** KaTeX markup with every style attribute moved to data-style. KaTeX writes a quote inside text or a value as &quot;, so only a real attribute matches. */
export const styleAsData = (html: string): string => html.replaceAll(' style="', ' data-style="');

/** Every style property KaTeX writes (0.19.1), and the only ones a formula may set. A test fails when KaTeX writes another. */
export const FORMULA_STYLES: ReadonlySet<string> = new Set([
  "background-color", "border", "border-bottom-width", "border-color", "border-right-style", "border-right-width",
  "border-style", "border-top-width", "border-width", "bottom", "color", "height", "left", "margin", "margin-left",
  "margin-right", "margin-top", "min-width", "padding-left", "position", "text-shadow", "top", "vertical-align", "width",
]);

/** Applies the styles that `styleAsData` set aside to the elements inside `root`, one allowed property at a time. */
export function applyStyles(root: Element): void {
  for (const element of root.querySelectorAll<HTMLElement | SVGElement | MathMLElement>("[data-style]")) {
    // An older browser gives MathML elements no style object; it lays MathML out by itself.
    if (element.style) {
      for (const declaration of element.getAttribute("data-style")!.split(";")) {
        const colon = declaration.indexOf(":");
        const name = declaration.slice(0, colon).trim();
        const value = declaration.slice(colon + 1).trim();
        // A row (`\\[-20em]`) never goes above the one before it: formula.css clips a part of a formula, not where the part stands.
        if (name === "margin-top" && value.startsWith("-") && element.classList.contains("katex-newline")) continue;
        if (FORMULA_STYLES.has(name)) element.style.setProperty(name, value);
      }
    }
    element.removeAttribute("data-style");
  }
}

/** Draws KaTeX markup (`renderTex`, trust off) into `root`. */
export function paintFormula(root: Element, html: string): void {
  root.innerHTML = styleAsData(html);
  applyStyles(root);
}
