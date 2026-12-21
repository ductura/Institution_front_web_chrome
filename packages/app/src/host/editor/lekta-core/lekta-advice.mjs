// WEB-LEKTA-SAVJETI: the Lekta advice checks the editor shows in Pregled, taken unchanged from the pinned package
// (packages/lekta). A plain module with its types in the .d.mts beside it, the same way as ./lekta-reference.mjs,
// so the host's typecheck does not read Lekta's own sources under its stricter settings. Nothing here leaves the browser.
export { grammarLint } from "../../../../../lekta/src/audits/grammar-hr.ts";
export { analyzeNumericConsistency } from "../../../../../lekta/src/audits/numeric-consistency.ts";
export { submissionLint } from "../../../../../lekta/src/audits/submission-lint.ts";
