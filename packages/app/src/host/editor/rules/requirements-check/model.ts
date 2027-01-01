// WEB-LEKTA-JEZGRA: the core's report as lines for the dialog, grouped by area. Pure.
import type { RulesRead } from "../../format-check/format-rules-port";
import { coreDocOf } from "../../lekta-core";
import { runCore } from "../../lekta-core/report";
import type { CoreArea, CoreFinding, CoreReport, CoreRules } from "../../lekta-core/types";
import type { Node } from "@tiptap/pm/model";
import { facultyViewOf } from "../faculty-rules-model";
import { requirementsHr as t } from "./messages.hr";

export const AREAS: readonly CoreArea[] = ["headings", "sections", "announcements", "scope", "contents", "elements", "consistency", "keywords", "references", "legal"];

/** The faculty's rules as the core reads them; `null` while they are not here, never an empty set that would read "fine". */
export function coreRulesOf(read: RulesRead | null): CoreRules | null {
  if (read === null || read.kind !== "ready") return null;
  const { wordMin, wordMax, requiredSections } = read.rules;
  return { wordMin, wordMax, requiredSections };
}

/** The rules for the panel row: only where the window it opens has a list too, so not without a faculty package. */
export function rowRulesOf(read: RulesRead | null): CoreRules | null {
  return facultyViewOf(read)?.kind === "ready" ? coreRulesOf(read) : null;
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

// ED-POB-171: retain only rule and block identities. Report order, paragraph
// positions, the current word count and excerpts are not finding identities.
type Snapshot = ReadonlyMap<string, readonly (string | null)[]>;
export type Progress = { resolved: number; remaining: number; added: number };

export function deviationSnapshot(doc: Node, report: CoreReport): Snapshot {
  const result = new Map<string, (string | null)[]>();
  const ids = new Set<string>();
  const duplicates = new Set<string>();
  doc.forEach(node => {
    const id = node.attrs.nodeId;
    if (ids.has(id)) duplicates.add(id);
    ids.add(id);
  });
  for (const f of report.findings) {
    if (f.status !== "deviation") continue;
    const key = JSON.stringify([f.area, f.id]);
    const places = result.get(key) ?? [];
    // Lekta reports all missing sections as a single line. A single name comes
    // from the rules. Multiple names cannot be safely separated by commas.
    if (f.id === "sections-missing") {
      const { n, names } = f.values;
      places.push(n === 1 && typeof names === "string" && names ? names : null);
      result.set(key, places);
      continue;
    }
    // These are single document-wide checks even if the report points to an example.
    const global = f.area === "scope" || f.area === "contents"
      || f.id === "mixed-numbering" || f.id === "heading-language";
    // The report has no stable citation, footnote or variant identifier.
    const local = f.area === "headings" || f.area === "elements";
    const id = local && f.block !== undefined ? doc.maybeChild(f.block)?.attrs.nodeId : null;
    places.push(global ? "" : typeof id === "string" && id && !duplicates.has(id) ? id : null);
    result.set(key, places);
  }
  return result;
}

export function compareDeviations(before: Snapshot, after: Snapshot): Progress | null {
  const counts = { resolved: 0, remaining: 0, added: 0 };
  for (const rule of new Set([...before.keys(), ...after.keys()])) {
    const old = before.get(rule) ?? [];
    const now = after.get(rule) ?? [];
    const unique = new Set(old);
    if (old.length && now.length && (unique.has(null) || now.includes(null)
      || unique.size !== old.length || new Set(now).size !== now.length)) return null;
    const remaining = now.filter(id => unique.has(id)).length;
    counts.remaining += remaining;
    counts.resolved += old.length - remaining;
    counts.added += now.length - remaining;
  }
  return counts;
}
