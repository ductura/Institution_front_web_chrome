// The report: Lekta's checks (packages/lekta/src/core), then the two that need the editor: citations against the work's
// own list of sources, and footnotes of a legal paper. Pure; `runCore` reads one snapshot of the document.
import { runCore as runLekta } from "../../../../../lekta/ductura/jezgra.mjs";
import { checkLegal } from "./legal";
import { checkReferences } from "./references";
import type { CoreDoc, CoreFinding, CoreReport, CoreRules } from "./types";

export function runCore(doc: CoreDoc, rules: CoreRules): CoreReport {
  const findings: CoreFinding[] = [...runLekta(doc, rules).findings, ...checkReferences(doc), ...checkLegal(doc)];
  return { findings, deviations: findings.filter((f) => f.status === "deviation").length };
}
