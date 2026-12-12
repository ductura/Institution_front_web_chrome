import { describe, expect, it } from 'vitest';
import { buildTitlePage, ensureTemplatesHeavy, countText, formatCitation, organizeBibliography, selectTemplate, SOURCE_TYPE_FIELDS, templateUnitIds, unitNames } from './alati.mjs';

// WEB-LEKTA-ALATI: the host's door into the tool logic; alati.d.ts describes exactly these.
describe('alati', () => {
  it('runs the real tool logic', () => {
    expect(formatCitation({ type: 'knjiga', authors: 'Izmišljeni, Ivan', title: 'Naslov', year: '2020' }, 'ieee').citation).toContain('Naslov');
    expect(Object.keys(SOURCE_TYPE_FIELDS)).toEqual(['knjiga', 'clanak', 'poglavlje', 'mrezni', 'zavrsni', 'propis']);
    expect(organizeBibliography('A, A. (2020). X.\nA, A. (2020). X.').duplicatesRemoved).toBe(1);
    expect(countText('a'.repeat(1800)).kartice).toBe(1);
    expect(buildTitlePage({ title: 'Naslov' }).lines.map((l) => l.text)).toContain('Naslov');
  });
  it('knows the units with a template, by name, and falls back to none for an unknown one', async () => {
    await ensureTemplatesHeavy();
    const ids = templateUnitIds();
    expect(ids.length).toBeGreaterThan(5);
    expect(ids.every((id) => selectTemplate(id, 'seminar').template !== null)).toBe(true);
    expect(selectTemplate('nepostojeci', 'seminar')).toMatchObject({ template: null, provenance: 'generic' });
    expect(Object.keys(unitNames()).length).toBeGreaterThan(5);
  });
});
