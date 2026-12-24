// LM-E1-WEB: the Lekta functions the local export runs, taken from the pinned package (packages/lekta). A plain
// module with its types in the .d.mts beside it, so the host's typecheck does not read Lekta's own sources under
// its stricter settings (the same way lekta-core does it).
export { ensureTemplatesHeavy, selectTemplate, TITLE_PAGE_TEMPLATES } from "../../../../../lekta/src/title-pages/template-loader.ts";
export { buildTitlePage } from "../../../../../lekta/src/tools/title-page.ts";
export { readZip, writeZip } from "../../../../../lekta/src/repair/zip-codec.ts";
