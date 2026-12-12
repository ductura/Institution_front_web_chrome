// WEB-LEKTA-ALATI: the one door the host's reading tools (packages/app/src/host/lekta/alati) use into Lekta's own
// tool logic. The host type-checks stricter than Lekta (noUncheckedIndexedAccess), so it sees alati.d.ts instead of
// this file's sources (package.json exports, "types"); at run time this file is the one that runs.
import catalog from '../data/catalog/zagreb-catalog.json';
import { ensureTemplatesHeavy, selectTemplate, templatesHeavyLoaded, TITLE_PAGE_TEMPLATES } from '../src/title-pages/template-loader';
import { bibliographyText, organizeBibliography } from '../src/tools/bibliography';
import { formatCitation, SOURCE_TYPE_FIELDS } from '../src/tools/citation';
import { countText } from '../src/tools/counter';
import { buildStatement, statementText } from '../src/tools/statement';
import { buildTitlePage, titlePageText } from '../src/tools/title-page';

export { ensureTemplatesHeavy, templatesHeavyLoaded, bibliographyText, buildStatement, buildTitlePage, countText, formatCitation, organizeBibliography, selectTemplate, SOURCE_TYPE_FIELDS, statementText, titlePageText };

/** Id -> name of every institution and unit of the catalogue. */
export function unitNames(): Record<string, string> {
  const names: Record<string, string> = {};
  for (const inst of catalog as { id: string; name: string; units?: { id: string; name: string }[] }[]) {
    names[inst.id] = inst.name;
    for (const u of inst.units ?? []) names[u.id] = u.name;
  }
  return names;
}

/** The unit ids Lekta has a title-page template for (a level suffix of the id is left to the template). */
export function templateUnitIds(): string[] {
  return [...new Set(TITLE_PAGE_TEMPLATES.map((t) => t.unitId))];
}
