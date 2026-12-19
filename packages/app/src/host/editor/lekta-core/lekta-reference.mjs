// WEB-LEKTA-JEZGRA: the Lekta functions the identity test runs the core against, taken from the pinned package
// (packages/lekta). A plain module with its types in the .d.mts beside it, so the host's typecheck does not read
// Lekta's own sources under its stricter settings (the same way the host reads packages/lekta/ductura/*.mjs).
export { manualTocCandidates } from "../../../../../lekta/src/analysis/field-integrity.ts";
export { detectHeadingStructure, headingNumberPrefix } from "../../../../../lekta/src/analysis/heading-structure.ts";
export { analyzeRequiredSectionsStructure } from "../../../../../lekta/src/analysis/required-sections-structure.ts";
