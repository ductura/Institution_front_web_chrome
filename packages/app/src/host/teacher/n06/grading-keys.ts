// NTE-UPU-2: the fast path to grading from the keyboard. Alt+K jumps to the criteria marks, Alt+G to the working grade.
// Both live in the tools fold of the review page; the shortcut opens the fold and moves focus, nothing is saved by a key.
import { rubricMarksHr, workGradeHr } from "../work/rubric/messages.hr";

export type GradingTarget = "criteria" | "grade";

const HEADINGS: Record<GradingTarget, string> = { criteria: rubricMarksHr.heading, grade: workGradeHr.heading };

/** Alt+K and Alt+G only: AltGr (Ctrl+Alt on some layouts), Meta, Shift, a held key and handled events are left alone. */
export function gradingTarget(event: Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey" | "repeat" | "defaultPrevented" | "isComposing">): GradingTarget | null {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat || event.defaultPrevented || event.isComposing) return null;
  const key = event.key.toLowerCase();
  return key === "k" ? "criteria" : key === "g" ? "grade" : null;
}

/** Opens the tools fold, then focuses the section. False when the section is not on the page (read failed or still loading). */
export function focusGrading(root: ParentNode, target: GradingTarget, tries = 30): boolean {
  const area = root.querySelector<HTMLElement>('[data-tool="tools"]');
  if (!area) return false;
  area.querySelector("details")?.setAttribute("open", "");
  const label = HEADINGS[target].replace(/["\\]/g, "\\$&");
  const section = area.querySelector<HTMLElement>(`section[aria-label="${label}"]`);
  if (!section) return false;
  if (!section.hasAttribute("tabindex")) section.tabIndex = -1;
  section.scrollIntoView?.({ block: "start" });
  section.focus({ preventScroll: true });
  // A fold that is just unfolding refuses focus until it has been drawn, so the next frame tries again.
  if (tries > 0 && section.ownerDocument.activeElement !== section) requestAnimationFrame(() => focusGrading(root, target, tries - 1));
  return true;
}
