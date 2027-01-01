// ED-POB-20: the faculty rules pass that runs in the checks worker (src/client/checks.worker.ts). The same
// `runCore` as the rules dialog; about 200 ms on a 100 page work, too long for the typing thread.
import { runCore } from "../../lekta-core/report";
import type { CoreDoc, CoreRules } from "../../lekta-core/types";

export type RulesRequest = { readonly id: number; readonly rules: CoreRules; readonly doc: CoreDoc };
/** `deviations` is null when the pass failed, so the page never keeps waiting for it. */
export type RulesAnswer = { readonly id: number; readonly deviations: number | null };

export function answerRules({ id, rules, doc }: RulesRequest): RulesAnswer {
  try {
    return { id, deviations: runCore(doc, rules).deviations };
  } catch {
    return { id, deviations: null };
  }
}
