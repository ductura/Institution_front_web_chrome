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
