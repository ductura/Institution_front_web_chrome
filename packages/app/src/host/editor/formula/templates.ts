/**
 * Blanks of the host's formula dialog (WEB-V21-STEM-FORMULA-DIJALOG). A shape
 * keeps its blanks as "□"; `nextHole` finds the next one so Tab can walk
 * through them, and `hasHoles` stops confirming while any is left. The shapes
 * themselves are in shapes.ts, the offered set in catalogue.ts.
 */

export const HOLE = "□";

export const hasHoles = (tex: string): boolean => tex.includes(HOLE);

export const countHoles = (tex: string): number => tex.split(HOLE).length - 1;

/** The index of the first blank at or after `from`, wrapping round; -1 when none. */
export function nextHole(tex: string, from: number): number {
  const at = tex.indexOf(HOLE, Math.max(0, from));
  return at !== -1 ? at : tex.indexOf(HOLE);
}

/**
 * `template` put into `tex` over the selection `[start, end)`: a selection that
 * is not empty fills the first blank. Returns the new text and where the
 * cursor goes (the first blank of the inserted shape, else its end).
 */
export function applyTemplate(tex: string, start: number, end: number, template: string): { tex: string; caret: number; caretEnd: number } {
  const from = Math.max(0, Math.min(start, tex.length));
  const to = Math.max(from, Math.min(end, tex.length));
  const selected = tex.slice(from, to);
  const filled = selected !== "" && template.includes(HOLE) ? template.replace(HOLE, () => selected) : template;
  const next = tex.slice(0, from) + filled + tex.slice(to);
  const hole = next.indexOf(HOLE, from);
  return hole !== -1 && hole < from + filled.length
    ? { tex: next, caret: hole, caretEnd: hole + HOLE.length }
    : { tex: next, caret: from + filled.length, caretEnd: from + filled.length };
}
