import type { Step } from "@tiptap/pm/transform";

/**
 * The steps `step` is made of. Undo of a mark change that touches several runs of text (another link over a link, bold
 * around a footnote) is one ProseMirror step that holds many (`markSet`). Neither the evidence format nor a check by
 * step class knows it; its parts, one after another, do the same.
 */
export function stepParts(step: Step): Step[] {
  const { steps } = step as Step & { steps?: unknown };
  return (step.constructor.prototype as { jsonID?: unknown }).jsonID === "markSet" && Array.isArray(steps) ? (steps as Step[]).flatMap(stepParts) : [step];
}
