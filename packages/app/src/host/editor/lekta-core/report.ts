// The report: Lekta's checks (packages/lekta/src/core), then Ductura's: citations against the work's own
// list of sources, footnotes of a legal paper and the advice on key words. Pure; `runCore` reads one snapshot of the document.
import { runCore as runLekta } from "../../../../../lekta/ductura/jezgra.mjs";
import { checkKeywords } from "./keywords";
import { checkLegal } from "./legal";
import { checkReferences } from "./references";
import type { CoreDoc, CoreFinding, CoreReport, CoreRules } from "./types";

export function runCore(doc: CoreDoc, rules: CoreRules): CoreReport {
  const findings: CoreFinding[] = [...runLekta(doc, rules).findings, ...checkReferences(doc), ...checkLegal(doc), ...checkKeywords(doc)];
  return { findings, deviations: findings.filter((f) => f.status === "deviation").length };
}
