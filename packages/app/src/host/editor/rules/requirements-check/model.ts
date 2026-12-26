// WEB-LEKTA-JEZGRA: the core's report as lines for the dialog, grouped by area. Pure.
import type { RulesRead } from "../../format-check/format-rules-port";
import { coreDocOf } from "../../lekta-core";
import { runCore } from "../../lekta-core/report";
import type { CoreArea, CoreFinding, CoreReport, CoreRules } from "../../lekta-core/types";
import type { Node } from "@tiptap/pm/model";
import { requirementsHr as t } from "./messages.hr";

export const AREAS: readonly CoreArea[] = ["headings", "sections", "announcements", "scope", "contents", "elements", "consistency", "references", "legal"];

/** The faculty's rules as the core reads them; `null` while they are not here, never an empty set that would read "fine". */
export function coreRulesOf(read: RulesRead | null): CoreRules | null {
  if (read === null || read.kind !== "ready") return null;
  const { wordMin, wordMax, requiredSections } = read.rules;
  return { wordMin, wordMax, requiredSections };
}

export type Line = { readonly key: string; readonly state: CoreFinding["status"]; readonly text: string; readonly block: number | null };
export type Group = { readonly area: CoreArea; readonly title: string; readonly lines: readonly Line[] };

export function lineOf(f: CoreFinding, n: number): Line {
  const message = (t.finding as Record<string, string | ((v: Readonly<Record<string, string | number>>) => string)>)[f.id];
  const text = typeof message === "function" ? message(f.values) : (message ?? f.id);
  return { key: `${f.area}-${f.id}-${f.block ?? "x"}-${n}`, state: f.status, text, block: f.block ?? null };
}

export function groupsOf(report: CoreReport): Group[] {
  return AREAS.map((area) => ({
    area, title: t.area[area],
    lines: report.findings.map((f, n) => [f, n] as const).filter(([f]) => f.area === area).map(([f, n]) => lineOf(f, n)),
  })).filter((g) => g.lines.length > 0);
}

/** One snapshot of the editor's document against the rules. Call on opening and on request, never on a keystroke. */
export function snapshotReport(doc: Node, rules: CoreRules): CoreReport {
  return runCore(coreDocOf(doc), rules);
}
