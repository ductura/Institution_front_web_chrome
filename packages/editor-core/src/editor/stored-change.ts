// This writer's unsent changes as plain values, for the journal (IP-5): they outlive the tab and move over others'
// changes after it as they would have before. Two steps of the editor's own have no written form of the format's.
import type { Node as PmNode, Schema } from "@tiptap/pm/model";
import { ReplaceStep, Step } from "@tiptap/pm/transform";

import { movedNodeIds, nodeIdFixesOf } from "./identity";
import { atomWords, wordsIn } from "./returned-text";
import type { ChangeOrigin } from "./source";
import { RepairRuns } from "./storable-input";

export type StoredStep =
  | { readonly kind: "step"; readonly json: unknown }
  | { readonly kind: "ids"; readonly fixes: readonly { readonly pos: number; readonly id: unknown }[] }
  | { readonly kind: "text"; readonly repairs: readonly { readonly from: number; readonly to: number; readonly text: string; readonly marks: readonly unknown[] }[] };

/** `part`: changes of two parts never share a segment. `whole`: what an import must arrive with; null for any other change. */
export type StoredChange = { readonly origin: ChangeOrigin; readonly part: number; readonly whole: string | null; readonly steps: readonly StoredStep[] };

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

/** The words of a kept change that cannot be put back, read without the schema. */
export function wordsOfStored(change: StoredChange): string {
  const words = (value: unknown): string => {
    if (Array.isArray(value)) return value.map(words).filter(Boolean).join("\n");
    if (typeof value !== "object" || value === null) return "";
    const { text, attrs, content, slice, attr, value: set, repairs } = value as Record<string, unknown>;
    if (typeof text === "string") return text;
    const own = typeof attr === "string" ? (attr === "nodeId" ? "" : wordsIn(set)) : attrs ? atomWords({ attrs: attrs as Record<string, unknown> }) : "";
    // Runs of one line stand side by side; blocks one under another.
    const inside = Array.isArray(content) ? content.map(words).join(content.every((part) => (part as { type?: unknown } | null)?.type === "text") ? "" : "\n") : "";
    return [own, inside, words(slice), words(repairs)].filter(Boolean).join("\n");
  };
  return change.steps.map((step) => words(step.kind === "step" ? step.json : step.kind === "text" ? step : null)).filter(Boolean).join("\n");
}
