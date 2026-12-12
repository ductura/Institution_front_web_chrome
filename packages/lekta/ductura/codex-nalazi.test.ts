// @vitest-environment node
// Tri Codex P2 nalaza (PR #1973) ispravljena u zakrpi nad Lektinim izvorom; svaki test pada bez ispravka.
import { describe, expect, it, vi } from 'vitest';
import { documentFingerprintFromResult, linkVerdict } from '../src/history/revision-snapshot';
import { enrichWithCrossref } from '../src/citations/bibliography-enrichment';
import { RepairWorkflowController, type RepairWorkflowAdapter } from '../src/repair/workflow-controller';

const generic = [
  { level: 1, text: 'Uvod' }, { level: 1, text: 'Rasprava' }, { level: 1, text: 'Zaključak' },
];
const rad = (title: string, author: string, headings = generic) =>
  documentFingerprintFromResult({ documentStructure: { title, author, headings } });

describe('linkVerdict: genericki naslovi i proturječan identitet', () => {
  it('tri genericka naslova uz razlicit naslov i autora NISU isti rad', () => {
    const a = rad('Klimatske promjene u priobalju', 'Ana Anić');
    const b = rad('Povijest tiskarstva', 'Ivo Ivić');
    expect(linkVerdict(a, b)).not.toBe('same');
  });
  it('tri genericka naslova bez naslova i autora ne povezuju radove', () => {
    expect(linkVerdict(rad('', '', generic), rad('', '', generic))).not.toBe('same');
  });
  it('isti rad s razlikovnim poglavljima bez naslova i autora i dalje je "same"', () => {
    const h = [...generic, { level: 1, text: 'Obnovljivi izvori energije' }, { level: 1, text: 'Pomorski promet' }, { level: 1, text: 'Lučka infrastruktura' }];
    expect(linkVerdict(rad('', '', h), rad('', '', h))).toBe('same');
  });
  it('razlicit naslov ne pregazi se slicnoscu razlikovnih poglavlja', () => {
    const h = [{ level: 1, text: 'Obnovljivi izvori energije' }, { level: 1, text: 'Pomorski promet' }, { level: 1, text: 'Lučka infrastruktura' }];
    expect(linkVerdict(rad('Prvi naslov rada o energiji', 'Ana Anić', h), rad('Drugi naslov rada o prometu', 'Ivo Ivić', h))).not.toBe('same');
  });
});

describe('enrichWithCrossref: bodovanje naslova cuva granice rijeci', () => {
  it('blizi naslov pobjedjuje nepovezani prvi rezultat', async () => {
    const item = (title: string, doi: string) => ({ DOI: doi, title: [title], issued: { 'date-parts': [[2020]] } });
    const fetchImpl = async () => ({
      ok: true, status: 200,
      json: async () => ({ message: { items: [item('Zbirka recepata za ljeto', '10.1/a'), item('Climate change impacts on coastal cities worldwide', '10.1/b')] } }),
    });
    const result = await enrichWithCrossref(
      [{ id: 'b-1', fields: { title: 'Climate change impacts on coastal cities' } }],
      { consent: true, fetchImpl: fetchImpl as never },
    );
    expect(result[0]?.fields.doi).toBe('10.1/b');
  });
});

describe('RepairWorkflowController: izuzetak provjere vodi u failed', () => {
  it('verify koji baci ostavlja radni tok oporavljivim', async () => {
    const adapter: RepairWorkflowAdapter<{ ids: string[] }, { ok: true }> = {
      buildRequest: (selection) => ({ ids: [...selection] }),
      run: async () => ({ ok: true }),
      verify: async () => { throw new Error('ponovna analiza nije uspjela'); },
    };
    const controller = new RepairWorkflowController(adapter, 's');
    controller.plan(['spacing']);
    const state = await controller.start();
    expect(state.phase).toBe('failed');
    expect(state.lastError).toBe('ponovna analiza nije uspjela');
    expect(controller.backToPlan()).toBe(true);
    expect(controller.getState().phase).toBe('ready');
  });
});

describe('submissionMetadataFixer: zamjena ne tumaci znakove dolara', () => {
  it('"$&" i "$1" u novom naslovu zapisuju se doslovno', async () => {
    const { submissionMetadataFixer } = await import('../src/repair/submission-metadata-fixer');
    const { submissionMetadataFingerprint } = await import('../src/analysis/cross-file-submission-consistency');
    const core = '<cp:coreProperties><dc:title>Stari</dc:title></cp:coreProperties>';
    const parts = { packageXmlParts: { 'docProps/core.xml': core } } as never;
    const replacementText = 'Cijena $& i $1 u $$ eurima';
    const out = submissionMetadataFixer(parts, {
      version: 1,
      fields: [{ field: 'title', part: 'docProps/core.xml', before: 'Stari', replacementText, fingerprint: submissionMetadataFingerprint('title', 'Stari'), confirmed: true }],
    });
    expect(out.applied).toBe(true);
    expect((out.parts as { packageXmlParts: Record<string, string> }).packageXmlParts['docProps/core.xml'])
      .toBe('<cp:coreProperties><dc:title>Cijena $&amp; i $1 u $$ eurima</dc:title></cp:coreProperties>');
  });
});

describe('cancelActiveSourceCrossCheck: prekid namiruje obecanje', () => {
  it('obecanje tekuce provjere se odbija, ne ostaje u cekanju', async () => {
    const terminate = vi.fn();
    class FakeWorker { onerror: unknown; onmessage: unknown; postMessage() {} terminate = terminate; }
    vi.stubGlobal('Worker', FakeWorker);
    try {
      const mod = await import('../src/analysis/source-cross-check-client');
      const pending = mod.analyzeSourceCrossCheckOffThread([{ index: 0, text: 'a' }], []);
      const outcome = pending.then(() => 'resolved', (e: Error) => e.message);
      expect(mod.cancelActiveSourceCrossCheck()).toBe(true);
      await expect(outcome).resolves.toBe('Provjera s izvorima je prekinuta.');
      expect(terminate).toHaveBeenCalled();
      expect(mod.cancelActiveSourceCrossCheck()).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

// Neriješene niti vlaka (#1973, #1980, #1981, #1985): svaki test pada bez ispravka u zakrpi.
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

describe('linkDoiFixer: prva hiperveza stvara dokument relacija', () => {
  it('bez dokumenta relacija r:id pokazuje na relaciju koja stvarno postoji', async () => {
    const { linkDoiFixer } = await import('../src/repair/link-doi-fixer');
    const { extractBodyParagraphs } = await import('../src/analysis/typography-structure');
    const documentXml = `<w:document ${W}><w:body><w:p><w:r><w:t>doi:10.1234/abc</w:t></w:r></w:p></w:body></w:document>`;
    const anchor = extractBodyParagraphs(documentXml)[0];
    const operation = { id: 'doi', part: 'word/document.xml', paragraphIndex: 1, start: 0, end: 15, anchorFingerprint: anchor.fingerprint, before: 'doi:10.1234/abc', replacementText: 'https://doi.org/10.1234/abc', targetUrl: 'https://doi.org/10.1234/abc', action: 'normalize-doi' as const, confirmed: true as const };
    for (const documentRelsXml of [undefined, '', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>']) {
      const out = linkDoiFixer({ documentXml, stylesXml: '', documentRelsXml } as never, { version: 1, operations: [operation] });
      expect(out.applied).toBe(true);
      const rels = (out.parts as { documentRelsXml: string }).documentRelsXml;
      expect(rels).toContain('<Relationships');
      expect(rels).toContain('</Relationships>');
      const id = out.parts.documentXml.match(/<w:hyperlink r:id="([^"]+)"/)?.[1];
      expect(id).toBeTruthy();
      expect(rels).toContain(`Id="${id}"`);
      expect(rels).toContain('https://doi.org/10.1234/abc');
    }
  });
});

describe('linkDoiFixer: uklanjanje pracenja gleda trenutnu adresu', () => {
  it('adresa s utm_ parametrom u tekstu i relaciji se stvarno ocisti, ne preskace se', async () => {
    const { linkDoiFixer } = await import('../src/repair/link-doi-fixer');
    const { extractBodyParagraphs } = await import('../src/analysis/typography-structure');
    const dirty = 'https://primjer.hr/rad?utm_source=x';
    const clean = 'https://primjer.hr/rad';
    const documentXml = `<w:document ${W} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body><w:p><w:hyperlink r:id="rId1"><w:r><w:t>${dirty}</w:t></w:r></w:hyperlink></w:p></w:body></w:document>`;
    const rels = `<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${dirty}" TargetMode="External"/></Relationships>`;
    const anchor = extractBodyParagraphs(documentXml)[0];
    const operation = { id: 't', part: 'word/document.xml', paragraphIndex: 1, start: 0, end: dirty.length, anchorFingerprint: anchor.fingerprint, before: dirty, replacementText: clean, targetUrl: clean, action: 'remove-tracking' as const, confirmed: true as const };
    const out = linkDoiFixer({ documentXml, stylesXml: '', documentRelsXml: rels } as never, { version: 1, operations: [operation] });
    expect(out.reason).not.toBe('already-ok');
    expect(out.applied).toBe(true);
    expect(out.parts.documentXml).not.toContain('utm_source');
    expect((out.parts as { documentRelsXml: string }).documentRelsXml).not.toContain('utm_source');
    // Vec ocisceno stanje i dalje je already-ok.
    expect(linkDoiFixer(out.parts, { version: 1, operations: [operation] }).reason).toBe('already-ok');
  });
});

describe('verifyReferences: rok prekida i poziv u tijeku', () => {
  it('prijenos koji nikad ne odgovori ne drzi seriju iza roka', async () => {
    const { verifyReferences, _clearExistenceCache } = await import('../src/citations/verify-existence');
    _clearExistenceCache();
    let signalSeen: AbortSignal | undefined;
    const fetchImpl = ((_url: string, init?: { signal?: AbortSignal }) => { signalSeen = init?.signal; return new Promise(() => {}); }) as never;
    const started = Date.now();
    const out = await verifyReferences([{ doi: '10.1234/spor' }, { doi: '10.1234/drugi' }], { fetchImpl, delayMs: 0, deadlineMs: 50 });
    expect(Date.now() - started).toBeLessThan(2000);
    expect(out.map((r) => r.verdict)).toEqual(['unchecked', 'unchecked']);
    expect(signalSeen?.aborted).toBe(true);
  });
});

describe('analyzeConsistencyStructure: isto pojavljivanje se ne broji dvaput', () => {
  it('kratica koju pogode dva uzorka ima jedno pojavljivanje po mjestu', async () => {
    const { analyzeConsistencyStructure } = await import('../src/analysis/consistency-structure');
    const p = (t: string) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`;
    const documentXml = `<w:document ${W}><w:body>${p('Studija HAZU i Hrvatska akademija znanosti i umjetnosti.')}${p('Zatim Hrvatska akademija znanosti i umjetnosti ponovno.')}</w:body></w:document>`;
    const result = analyzeConsistencyStructure({ documentXml } as never);
    for (const group of result.groups) for (const variant of group.variants) {
      const keys = variant.occurrences.map((o) => `${o.paragraphIndex}:${o.start}:${o.end}`);
      expect(new Set(keys).size).toBe(keys.length);
      expect(variant.count).toBe(variant.occurrences.length);
    }
  });
});

describe('linkVerdict: isti autor s genericnim poglavljima ne daje "same"', () => {
  it('dva razlicita rada istog autora bez razlikovnih poglavlja traze potvrdu', () => {
    const a = rad('Klimatske promjene u priobalju', 'Ana Anić');
    const b = rad('Povijest tiskarstva', 'Ana Anić');
    expect(linkVerdict(a, b)).not.toBe('same');
  });
});

// Niti vlaka #1988: svaki test pada bez ispravka u zakrpi.
describe('linkDoiFixer: adresa s "$&" zapisuje se doslovno', () => {
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink';
  it('uklanjanje pracenja ne tumaci "$&" u Target atributu', async () => {
    const { linkDoiFixer } = await import('../src/repair/link-doi-fixer');
    const { extractBodyParagraphs } = await import('../src/analysis/typography-structure');
    const dirty = 'https://primjer.hr/$&/rad?utm_source=x';
    const clean = 'https://primjer.hr/$&/rad';
    const esc = (s: string) => s.replace(/&/g, '&amp;');
    const documentXml = `<w:document ${W} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body><w:p><w:hyperlink r:id="rId1"><w:r><w:t>${esc(dirty)}</w:t></w:r></w:hyperlink></w:p></w:body></w:document>`;
    const rels = `<Relationships><Relationship Id="rId1" Type="${REL}" Target="${esc(dirty)}" TargetMode="External"/></Relationships>`;
    const anchor = extractBodyParagraphs(documentXml)[0];
    const operation = { id: 't', part: 'word/document.xml', paragraphIndex: 1, start: 0, end: dirty.length, anchorFingerprint: anchor.fingerprint, before: dirty, replacementText: clean, targetUrl: clean, action: 'remove-tracking' as const, confirmed: true as const };
    const out = linkDoiFixer({ documentXml, stylesXml: '', documentRelsXml: rels } as never, { version: 1, operations: [operation] });
    expect(out.applied).toBe(true);
    const outRels = (out.parts as { documentRelsXml: string }).documentRelsXml;
    expect(outRels).toContain(`Target="${esc(clean)}"`);
    expect(outRels).not.toContain('Target="Target=');
  });
  it('nova relacija s "$&" u adresi ne umece pronadjeni tekst', async () => {
    const { linkDoiFixer } = await import('../src/repair/link-doi-fixer');
    const { extractBodyParagraphs } = await import('../src/analysis/typography-structure');
    const before = 'doi:10.1234/a$&b';
    const target = 'https://doi.org/10.1234/a$&b';
    const documentXml = `<w:document ${W}><w:body><w:p><w:r><w:t>${before.replace(/&/g, '&amp;')}</w:t></w:r></w:p></w:body></w:document>`;
    const anchor = extractBodyParagraphs(documentXml)[0];
    const operation = { id: 'doi', part: 'word/document.xml', paragraphIndex: 1, start: 0, end: before.length, anchorFingerprint: anchor.fingerprint, before, replacementText: target, targetUrl: target, action: 'normalize-doi' as const, confirmed: true as const };
    for (const documentRelsXml of ['<Relationships xmlns="x"></Relationships>', '<Relationships xmlns="x"/>']) {
      const out = linkDoiFixer({ documentXml, stylesXml: '', documentRelsXml } as never, { version: 1, operations: [operation] });
      expect(out.applied).toBe(true);
      const rels = (out.parts as { documentRelsXml: string }).documentRelsXml;
      expect(rels).toContain('Target="https://doi.org/10.1234/a$&amp;b"');
      expect(rels.match(/<\/Relationships>/g)).toHaveLength(1);
    }
  });
});

describe('normalizeSubmissionValue: naslov cuva slova x, 6 i 0', () => {
  it('"Model 2020" i "Model 22" nisu isti naslov', async () => {
    const { normalizeSubmissionValue, analyzeCrossFileSubmission } = await import('../src/analysis/cross-file-submission-consistency');
    expect(normalizeSubmissionValue('title', 'Model 2020')).toBe('model 2020');
    expect(normalizeSubmissionValue('title', 'Analiza x60 `Lex`')).toBe('analiza x60 lex');
    const result = analyzeCrossFileSubmission({
      files: [
        { name: 'rad.docx', type: 'docx', values: [{ field: 'title', value: 'Model 2020', source: 'docx' }] },
        { name: 'obrazac', type: 'form', values: [{ field: 'title', value: 'Model 22', source: 'form' }] },
      ],
      rules: { requiredFields: ['title'], titleComparison: 'exact' },
    });
    const issue = result.issues.find((i) => i.field === 'title');
    expect(issue?.status).not.toBe('consistent');
  });
});

describe('parseReferenceFile (CSL): datum pristupa u hrvatskom redoslijedu', () => {
  it('[[2026, 7, 3]] daje "3. 7. 2026.", djelomican datum ostaje ispravan', async () => {
    const { parseReferenceFile } = await import('../src/citations/import-references');
    const csl = (parts: unknown[]) => JSON.stringify([{ type: 'webpage', title: 'Izmisljena stranica', URL: 'https://primjer.hr/a', accessed: { 'date-parts': [parts] } }]);
    expect(parseReferenceFile(csl([2026, 7, 3]), 'csl')[0].fields.accessed).toBe('3. 7. 2026.');
    expect(parseReferenceFile(csl(['2026', '07', '03']), 'csl')[0].fields.accessed).toBe('3. 7. 2026.');
    expect(parseReferenceFile(csl([2026, 7]), 'csl')[0].fields.accessed).toBe('7. 2026.');
    expect(parseReferenceFile(csl([2026]), 'csl')[0].fields.accessed).toBe('2026.');
  });
});
