/**
 * KaTeX lays a formula out with style attributes. The page policy (style-src 'self') refuses those in any HTML string,
 * and in setAttribute("style") too, which is why `katex.render` is not enough: it sets the widths of roots, braces and
 * long arrows that way. Styles set through the CSSOM are allowed, so the markup carries them as data and they are applied
 * once the elements exist.
 */

/** KaTeX markup with every style attribute moved to data-style. KaTeX writes a quote inside text or a value as &quot;, so only a real attribute matches. */
export const styleAsData = (html: string): string => html.replaceAll(' style="', ' data-style="');

/** Applies the styles that `styleAsData` set aside to the elements inside `root`. */
export function applyStyles(root: Element): void {
  for (const element of root.querySelectorAll<HTMLElement | SVGElement | MathMLElement>("[data-style]")) {
    // An older browser gives MathML elements no style object; it lays MathML out by itself.
    if (element.style) element.style.cssText = element.getAttribute("data-style")!;
    element.removeAttribute("data-style");
  }
}

/** Draws KaTeX markup (`renderTex`, trust off) into `root`. */
export function paintFormula(root: Element, html: string): void {
  root.innerHTML = styleAsData(html);
  applyStyles(root);
}
