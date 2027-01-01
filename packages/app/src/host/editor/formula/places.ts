/**
 * ED-POB-45: which part of the drawn formula belongs to which field. Only for the preview, each field's text is wrapped in a
 * colour of our own (`\textcolor` needs no `trust` and keeps the spacing). The browser's MathML then carries the colour on an
 * `mstyle`, which is swapped for a data attribute; the stored LaTeX is never touched.
 */
import type { FoundShape, ShapeId } from "./shapes.ts";

export type Place = { shape: number; key: string };

const COLOUR = "#01fe";
/** Their argument is not LaTeX (chemistry, unit macros), so nothing may be put inside it. */
const OPAQUE: ReadonlySet<ShapeId> = new Set(["reaction", "substance", "quantity"]);

export function markPlaces(tex: string, shapes: readonly FoundShape[]): { tex: string; places: Place[] } {
  const places: Place[] = [];
  const cuts: { at: number; rank: number; put: string }[] = [];
  shapes.forEach((shape, index) => {
    if (OPAQUE.has(shape.id)) return;
    for (const [key, [from, to]] of Object.entries(shape.spans)) {
      if (from === to || places.length > 255) continue;
      const colour = `${COLOUR}${places.length.toString(16).padStart(2, "0")}`;
      places.push({ shape: index, key });
      // At one point a closing brace comes first; of two openings the outer (found first) comes first.
      cuts.push({ at: from, rank: places.length, put: `\\textcolor{${colour}}{` }, { at: to, rank: -places.length, put: "}" });
    }
  });
  let marked = "";
  let done = 0;
  for (const cut of cuts.sort((a, b) => a.at - b.at || a.rank - b.rank)) {
    marked += tex.slice(done, cut.at) + cut.put;
    done = cut.at;
  }
  return { tex: marked + tex.slice(done), places };
}

/** The colours out, the marks in; `tex` is what the drawing says about itself again. */
export function tagPlaces(root: Element, tex: string): void {
  const marks = root.querySelectorAll(`mstyle[mathcolor^="${COLOUR}"]`);
  if (!marks.length) return;
  for (const mark of marks) {
    mark.setAttribute("data-formula-place", String(parseInt(mark.getAttribute("mathcolor")!.slice(COLOUR.length), 16)));
    mark.removeAttribute("mathcolor");
  }
  const annotation = root.querySelector("annotation");
  if (annotation) annotation.textContent = tex.trim();
}
