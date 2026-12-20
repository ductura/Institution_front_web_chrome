// LM-D11-WEB: the one door into Lekta's legal citation engine (packages/lekta/src/citations/legal-citation.ts):
// classification of footnote sources, op. cit., Ibid., id., laws and gazette names, case law, footnotes against the
// bibliography. Ductura writes no rule of its own here ("Lekta uzvodno"). A plain module with its types in the .d.mts
// beside it, so the host's typecheck does not read Lekta's sources under its stricter settings.
export { buildLegalCitationEngine } from "../../../../../lekta/src/citations/legal-citation.ts";
