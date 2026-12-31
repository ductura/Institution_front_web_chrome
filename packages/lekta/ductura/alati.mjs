// WEB-LEKTA-ALATI: the one door the host's reading tools (packages/app/src/host/lekta/alati) use into Lekta's own
// tool logic. The host type-checks stricter than Lekta (noUncheckedIndexedAccess), so it sees alati.d.mts instead of
// this file's sources (the neighbouring alati.d.mts); at run time this file is the one that runs.
import catalog from '../data/catalog/zagreb-catalog.json';
import { ensureTemplatesHeavy, selectTemplate, templatesHeavyLoaded, TITLE_PAGE_TEMPLATES } from '../src/title-pages/template-loader.ts';
import { bibliographyText, organizeBibliography } from '../src/tools/bibliography.ts';
import { formatCitation, SOURCE_TYPE_FIELDS } from '../src/tools/citation.ts';
import { countText } from '../src/tools/counter.ts';
import { buildStatement, statementText } from '../src/tools/statement.ts';
import { buildTitlePage, titlePageText } from '../src/tools/title-page.ts';

export { ensureTemplatesHeavy, templatesHeavyLoaded, bibliographyText, buildStatement, buildTitlePage, countText, formatCitation, organizeBibliography, selectTemplate, SOURCE_TYPE_FIELDS, statementText, titlePageText };

/** Id -> name of every institution and unit of the catalogue. */
export function unitUniversities() {
  /** @type {Record<string, string>} */
  const names = {};
  for (const inst of /** @type {{ name: string; units?: { id: string }[] }[]} */ (catalog)) {
    for (const u of inst.units ?? []) names[u.id] = inst.name;
  }
  return names;
}

/** The names of the institutions and their units, by id. */
export function unitNames() {
  /** @type {Record<string, string>} */
  const names = {};
  for (const inst of /** @type {{ id: string; name: string; units?: { id: string; name: string }[] }[]} */ (catalog)) {
    names[inst.id] = inst.name;
    for (const u of inst.units ?? []) names[u.id] = u.name;
  }
  return names;
}

/** The unit ids Lekta has a title-page template for (a level suffix of the id is left to the template). */
export function templateUnitIds() {
  return [...new Set(TITLE_PAGE_TEMPLATES.map((t) => t.unitId))];
}
