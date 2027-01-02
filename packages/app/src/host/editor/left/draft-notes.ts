// OC-332, EF-170: the student's note on how they will write, and the log of why they changed the structure or the method.
// Both stay in the browser beside the other writing notes: never in the document, the export or a submission, and never graded.
export const STRATEGY_MAX = 1200;
export const DECISION_MAX = 500;
export const DECISIONS_MAX = 100;

export type Decision = { readonly id: string; readonly text: string; readonly at: string };

export const parseStrategy = (raw: unknown): string => (typeof raw === "string" ? raw.slice(0, STRATEGY_MAX) : "");

export function parseDecisions(raw: unknown): Decision[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item: unknown): Decision[] => {
    const d = item as Partial<Decision> | null;
    return d && typeof d.id === "string" && typeof d.text === "string" && d.text !== "" && typeof d.at === "string" && !Number.isNaN(Date.parse(d.at))
      ? [{ id: d.id, text: d.text.slice(0, DECISION_MAX), at: d.at }] : [];
  }).slice(0, DECISIONS_MAX);
}
