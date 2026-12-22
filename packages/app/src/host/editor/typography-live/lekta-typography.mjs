// LM-D6-WEB: Lekta's typography checks, taken unchanged from the pinned package (packages/lekta). A plain module with
// its types in the .d.mts beside it, the same way as ../lekta-core/lekta-advice.mjs, so the host's typecheck does not
// read Lekta's own sources under its stricter settings. Nothing here leaves the browser.
export { categoryForSafe, profileOccurrences, riskyText } from "../../../../../lekta/src/core/typography.ts";
export {
  typoLint, KIND_LABELS_HR, KIND_HOMOGLIF_CIRILICA, KIND_DECIMALNI_SEPARATOR, KIND_RAZMAK_UZ_ZAGRADU,
} from "../../../../../lekta/src/tools/typo-lint.ts";
