// EF-191: the first steps of writing, ticked off by what the document holds; nothing is stored.
import type { Node } from "@tiptap/pm/model";
import { citedOn } from "@/domain/citation/cited-on";

export const FIRST_STEP_WORDS = 50;
export type FirstStepKey = "title" | "chapter" | "text" | "citation";

/** The skeleton's hints in square brackets are not the student's text. */
const own = (text: string) => text.replace(/\[[^\]]*\]/g, " ").trim();

export function doneFirstSteps(doc: Node): ReadonlySet<FirstStepKey> {
  const done = new Set<FirstStepKey>();
  let words = 0;
  doc.descendants((node) => {
    if (citedOn(node).length > 0) done.add("citation");
    if (!node.isTextblock) return true;
    const text = own(node.textContent);
    if (node.type.name === "heading") {
      if (text) done.add(node.attrs.level === 1 ? "title" : "chapter");
    } else words += text ? text.split(/\s+/).length : 0;
    return true;
  });
  if (words >= FIRST_STEP_WORDS) done.add("text");
  return done;
}
