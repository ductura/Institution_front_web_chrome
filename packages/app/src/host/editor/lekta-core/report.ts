// The report: Lekta's checks (packages/lekta/src/core), then Ductura's: citations against the work's own
// list of sources, footnotes of a legal paper and the advice on key words. Pure; `runCore` reads one snapshot of the document.
import { runCore as runLekta } from "../../../../../lekta/ductura/jezgra.mjs";
import { checkKeywords } from "./keywords";
import { checkLegal } from "./legal";
import { checkOrigin } from "./origin";
import { checkReferences } from "./references";
import { referencesHeading } from "./references-heading";
import type { CoreDoc, CoreFinding, CoreReport, CoreRules } from "./types";

/** Once per name and kind of note, at its first place. The typed list of sources follows its own style of writing. */
function checkTaxa(doc: CoreDoc): CoreFinding[] {
  const heading = referencesHeading(doc.blocks);
  const end = heading < 0 ? Infinity : doc.blocks[heading]!.index;
  const out = new Map<string, CoreFinding>();
  for (const t of doc.taxa ?? []) {
    if (t.block >= end) continue;
    for (const id of [...(t.italic ? [] : ["taxon-italic"]), ...(t.cased ? [] : ["taxon-form"])]) {
      const key = `${id} ${t.name}`;
      if (!out.has(key)) out.set(key, { area: "consistency", id, status: "info", values: { name: t.name }, block: t.block });
    }
  }
  return [...out.values()];
}

export function runCore(doc: CoreDoc, rules: CoreRules): CoreReport {
  const origin = checkOrigin(doc);
  // Lekta reads typed captions only. "No captions" beside a reminder that names a table or a picture would contradict it.
  const lekta = runLekta(doc, rules).findings.filter((f) => origin.length === 0 || f.id !== "elements-none");
  const findings: CoreFinding[] = [...lekta, ...checkTaxa(doc), ...checkReferences(doc), ...checkLegal(doc), ...origin, ...checkKeywords(doc)];
  return { findings, deviations: findings.filter((f) => f.status === "deviation").length };
}
