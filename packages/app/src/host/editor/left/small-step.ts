// V22 (plan E10): the smallest next thing to do in one chapter, read from the structure of the work.
// It is asked for, never offered by watching the student: nothing here knows about time or pauses.
import type { Node as PmNode } from "@tiptap/pm/model";

import { crossReferenceTargets } from "@/editor/cross-references";
import { figureMentions } from "@/editor/figure-mentions";
import { NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/interop";
import { smallStepHr as t } from "./small-step.hr";

export type SmallStep = { readonly text: string; readonly pos?: number };

export type SmallStepInput = {
  readonly chapterId: string;
  readonly words: number;
  /** Places the student marked to come back to ("[izvor]", "[provjeri]"). */
  readonly holes: number;
  /** The first open task of the chapter. */
  readonly task?: string | undefined;
  /** The questions of the chapter's guide that are not ticked yet. */
  readonly questions?: readonly string[];
};

/** The first table or picture under the chapter's heading that no sentence of the work points to. */
function unmentioned(doc: PmNode, chapterId: string): SmallStep | null {
  let from = -1;
  let to = doc.content.size;
  let level = 0;
  doc.forEach((node, pos) => {
    if (node.type.name !== "heading") return;
    if (from < 0 && node.attrs[NODE_ID_ATTRIBUTE] === chapterId) { from = pos; level = Number(node.attrs.level); }
    else if (from >= 0 && pos < to && Number(node.attrs.level) <= level) to = pos;
  });
  if (from < 0) return null;
  for (const target of crossReferenceTargets(doc)) {
    if (target.group !== "figures" || target.pos < from || target.pos >= to) continue;
    const number = target.text.match(/\d[\d.]*$/)?.[0];
    const kind = doc.nodeAt(target.pos)?.type.name;
    if (number && (kind === "table" || kind === "image") && figureMentions(doc, target.pos)?.length === 0) {
      return { text: t.figure[kind](number), pos: target.pos };
    }
  }
  return null;
}

/** Never empty: a chapter with nothing left to point to still has one more paragraph to write. */
export function smallSteps(doc: PmNode, input: SmallStepInput): SmallStep[] {
  const steps: SmallStep[] = [];
  const figure = unmentioned(doc, input.chapterId);
  if (figure) steps.push(figure);
  if (input.words === 0) steps.push({ text: t.empty });
  if (input.holes > 0) steps.push({ text: t.hole });
  if (input.task) steps.push({ text: t.task(input.task) });
  for (const question of input.questions ?? []) steps.push({ text: t.question(question) });
  if (steps.length === 0) steps.push({ text: t.more });
  return steps;
}
