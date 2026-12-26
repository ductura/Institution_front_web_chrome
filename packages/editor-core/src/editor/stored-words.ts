// The form a change is kept in, and its words. No editor is loaded here: the journal reads this at sign-in and sign-out.
import type { ChangeOrigin } from "./source";

export type StoredStep =
  | { readonly kind: "step"; readonly json: unknown }
  | { readonly kind: "ids"; readonly fixes: readonly { readonly pos: number; readonly id: unknown }[] }
  | { readonly kind: "text"; readonly repairs: readonly { readonly from: number; readonly to: number; readonly text: string; readonly marks: readonly unknown[] }[] };

/** `part`: changes of two parts never share a segment. `whole`: what an import must arrive with; null for any other change. */
export type StoredChange = { readonly origin: ChangeOrigin; readonly part: number; readonly whole: string | null; readonly steps: readonly StoredStep[] };

/** The words an atom or an attribute holds: a footnote, the cells of a table, a caption, a formula. */
export function wordsIn(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(wordsIn).filter(Boolean).join("\n");
  return "";
}
const WORDS = ["title", "text", "rows", "caption", "tex", "source"];
export const atomWords = (node: { readonly attrs: Readonly<Record<string, unknown>> }) => WORDS.map((name) => wordsIn(node.attrs[name])).filter(Boolean).join("\n");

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
