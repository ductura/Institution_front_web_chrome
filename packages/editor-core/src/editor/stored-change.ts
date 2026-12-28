// This writer's unsent changes as plain values, for the journal (IP-5): they outlive the tab and move over others'
// changes after it as they would have before. Two steps of the editor's own have no written form of the format's.
import type { Node as PmNode, Schema } from "@tiptap/pm/model";
import { ReplaceStep, Step } from "@tiptap/pm/transform";

import { movedNodeIds, nodeIdFixesOf } from "./identity";
import { RepairRuns } from "./storable-input";
import type { StoredChange, StoredStep } from "./stored-words";

/** `before`: the document the step was made on. A step with no form at all is kept as what it did. */
export function storedStep(step: Step, before: () => PmNode): StoredStep {
  const fixes = nodeIdFixesOf(step);
  if (fixes) return { kind: "ids", fixes: fixes.map(({ pos, id }) => ({ pos, id })) };
  if (step instanceof RepairRuns) {
    return { kind: "text", repairs: step.repairs.map(({ from, to, text, marks }) => ({ from, to, text, marks: marks.map((mark) => mark.toJSON() as unknown) })) };
  }
  try {
    return { kind: "step", json: step.toJSON() as unknown };
  } catch {
    const doc = before();
    return { kind: "step", json: difference(doc, step.apply(doc).doc!).toJSON() as unknown };
  }
}

function difference(before: PmNode, after: PmNode): Step {
  const from = before.content.findDiffStart(after.content);
  const end = before.content.findDiffEnd(after.content);
  if (from === null || end === null) return new ReplaceStep(0, 0, after.slice(0, 0));
  const overlap = Math.max(0, from - Math.min(end.a, end.b));
  return new ReplaceStep(from, end.a + overlap, after.slice(from, end.b + overlap));
}

/** The steps of a kept change; null when one of them cannot be read. */
export function stepsOf(schema: Schema, change: StoredChange): Step[] | null {
  try {
    return change.steps.map((step) => {
      if (step.kind === "ids") return movedNodeIds(step.fixes);
      if (step.kind === "text") return new RepairRuns(step.repairs.map((repair) => ({ ...repair, marks: repair.marks.map((mark) => schema.markFromJSON(mark)) })));
      return Step.fromJSON(schema, step.json as Record<string, unknown>);
    });
  } catch {
    return null;
  }
}
