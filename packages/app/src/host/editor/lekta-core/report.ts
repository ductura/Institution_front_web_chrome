// The report: every area, in the order the interface shows them. Pure; `runCore` reads one snapshot of the document.
import { checkContents } from "./contents";
import { checkConsistency } from "./consistency";
import { checkElements } from "./elements";
import { checkHeadings } from "./headings";
import { checkLegal } from "./legal";
import { checkReferences } from "./references";
import { checkScope } from "./scope";
import { checkSections } from "./sections";
import type { CoreDoc, CoreReport, CoreRules } from "./types";

export function runCore(doc: CoreDoc, rules: CoreRules): CoreReport {
  const findings = [
    ...checkHeadings(doc, rules.maxHeadingLevel),
    ...checkSections(doc, rules.requiredSections),
    ...checkScope(doc, rules.wordMin, rules.wordMax),
    ...checkContents(doc),
    ...checkElements(doc),
    ...checkConsistency(doc),
    ...checkReferences(doc),
    ...checkLegal(doc),
  ];
  return { findings, deviations: findings.filter((f) => f.status === "deviation").length };
}
