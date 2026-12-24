// Lekta's checks over a document that does not come from Word (src/core), for the host. A plain module with its types
// in the .d.mts beside it, like ./popravak.mjs, so the host's typecheck does not read Lekta's sources under its
// stricter settings. Imported file by file, not through src/core/index.ts, so typography does not come along.
export { bodyWords } from '../src/core/scope.ts';
export { runCore } from '../src/core/report.ts';
export { aliasesOf } from '../src/core/sections.ts';
export { LITERATURE, matchesAlias, normalize, normalizedWithoutLeadingNumber } from '../src/core/text.ts';
