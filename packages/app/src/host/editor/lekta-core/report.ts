// The report: Lekta's checks (packages/lekta/src/core), then the two that need the editor: citations against the work's
// own list of sources, and footnotes of a legal paper. Pure; `runCore` reads one snapshot of the document.
import { runCore as runLekta } from "../../../../../lekta/ductura/jezgra.mjs";
import { checkLegal } from "./legal";
import { checkOrigin } from "./origin";
import { checkReferences } from "./references";
import type { CoreDoc, CoreFinding, CoreReport, CoreRules } from "./types";

export function runCore(doc: CoreDoc, rules: CoreRules): CoreReport {
  const origin = checkOrigin(doc);
  // Lekta reads typed captions only. "No captions" beside a reminder that names a table or a picture would contradict it.
  const lekta = runLekta(doc, rules).findings.filter((f) => origin.length === 0 || f.id !== "elements-none");
  const findings: CoreFinding[] = [...lekta, ...checkReferences(doc), ...checkLegal(doc), ...origin];
  return { findings, deviations: findings.filter((f) => f.status === "deviation").length };
}
