// PROC-DRIVE-WEB: the history of a stage's file from OneDrive / Google Drive, against a stand-in provider. The student first
// reads what is read and what is not, then connects, names one document, ticks versions, reads the previews and confirms;
// each kept version names its source (C-14, C-45). Nothing grades or marks it (C-6, C-7, C-8).
// Made-up data only, on a loopback-only Vite server with a stand-in client (as predaje-prikaz.spec.js); no stack.
// After pnpm install, run:
//   DUCTURA_ETAPE_OBLAK_FIXTURE=1 pnpm test:functional --project=chromium e2e/etape-verzije-oblak.spec.js
// With DUCTURA_SNIMKE=<folder> it also saves screenshots at 1440, 1250, 1050 and 400 px.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test, expect } from '@playwright/test';
import { axe } from './support/axe.js';

const STUDENT = '/etape-oblak/student';
const FORBIDDEN = /sumnjiv|naglo|\d+\s*%|\bocjen/i;

function fixtureEntry() {
  return `
import '@ductura/ui/fonts.css';
import '@ductura/ui/tokens.css';
import '@/app/globals.css';
import { createRoot } from 'react-dom/client';
import { StageVersions, WorkVersions } from '@/../packages/app/src/host/shared/milestone-versions/StageVersions';

const W = '6f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f';
const M1 = '7a2e4d63-9d2b-4c8f-8e3a-1b2c3d4e5f60';
const NEW1 = '11111111-1111-4111-8111-111111111111';
const NEW2 = '22222222-1111-4111-8111-111111111111';
const kept = [];
let connected = false;
const v = (versionId, confirmedMinute) => ({ versionId, milestoneId: M1, source: 'import', evidenceKind: 'imported', fileFormat: 'docx',
  rawByteLength: 900, confirmedMinute, sharedMinute: null });
const saved = { [NEW1]: '2026-12-06T08:00:00.000Z', [NEW2]: '2026-12-07T08:30:00.000Z' };
window.__calls = [];
const ok = (body, status = 200) => ({ ok: true, status, body });
const call = async (id, input) => {
  window.__calls.push(id);
  if (id === 'work.milestone-versions.get') return ok({ versions: kept });
  if (id === 'work.milestone-versions.cloud-source.get') return saved[input.params.versionId]
    ? ok({ versionId: input.params.versionId, source: 'import', provider: 'microsoft', providerSavedAt: saved[input.params.versionId] })
    : { ok: false, status: 404, code: 'not_found' };
  if (id === 'cloud-imports.providers.get') return ok({ providers: [{ provider: 'microsoft', enabled: true, connected }, { provider: 'google', enabled: true, connected: false }] });
  if (id === 'work.cloud-imports.connect.post') { connected = true; return ok({ authorizationUrl: 'https://lazni-pruzatelj.example/odobri', expiresAt: '2026-12-09T10:00:00.000Z' }); }
  if (id === 'cloud-imports.disconnect.post') { connected = false; return ok(undefined, 204); }
  if (id === 'work.cloud-imports.versions.get') return ok({ provider: input.params.provider, fileRef: input.query.fileRef, versions: [
    { versionId: 'ver-1', savedAt: '2026-12-06T08:00:00.000Z', byteLength: 1200 }, { versionId: 'ver-2', savedAt: '2026-12-07T08:30:00.000Z', byteLength: null } ] });
  if (id === 'work.cloud-imports.milestone-versions.post') return ok({ versions: input.body.versionIds.map((vid) => {
    const versionId = vid === 'ver-1' ? NEW1 : NEW2;
    return { versionId, milestoneId: M1, contentSha256: 'c'.repeat(64), source: 'import', evidenceKind: 'imported', provider: 'microsoft',
      providerSavedAt: saved[versionId], fileFormat: 'docx', rawByteLength: 900, expiresAt: '2026-12-09T10:00:00.000Z',
      content: { schemaVersion: 2, sources: [], nodes: [{ type: 'paragraph', children: [{ text: 'Izmišljeni odlomak o kompostiranju, verzija ' + vid + '.', marks: [] }] }] } };
  }) }, 201);
  if (id === 'work.milestone-versions.confirm.post') { kept.unshift(v(input.params.versionId, '2026-12-09T08:00:00.000Z')); return ok({ versionId: input.params.versionId, confirmedMinute: '2026-12-09T08:00:00.000Z' }); }
  return { ok: false, status: 404, code: 'not_found' };
};
createRoot(document.getElementById('root')).render(<main className="page"><h1>Etape rada</h1>
  <WorkVersions documentId={W} call={call} student={true}><ul><li><h3>Nacrt</h3><StageVersions milestoneId={M1} stage="Nacrt" /></li></ul></WorkVersions></main>);
`;
}

if (process.env.DUCTURA_ETAPE_OBLAK_FIXTURE === '1') test.describe('PROC-DRIVE-WEB · povijest verzija iz oblaka, izmišljeni podaci i lažni pružatelj', () => {
  test.describe.configure({ timeout: 90_000 });
  let server;
  let origin;
  const shots = process.env.DUCTURA_SNIMKE;

  test.beforeAll(async () => {
    const catalog = new URL('../catalog/', import.meta.url);
    const vite = await import(pathToFileURL(createRequire(new URL('package.json', catalog)).resolve('vite')).href);
    const id = vite.normalizePath(fileURLToPath(new URL('etape-oblak-student.jsx', catalog)));
    server = await vite.createServer({
      root: fileURLToPath(catalog),
      resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
      server: { host: '127.0.0.1', port: 0, ws: false, watch: null, fs: { strict: false } },
      plugins: [{
        name: 'etape-oblak-fixture',
        configureServer({ middlewares }) {
          middlewares.use((request, response, next) => {
            if (request.url !== STUDENT) return next();
            response.setHeader('Content-Type', 'text/html; charset=utf-8');
            response.end(`<!doctype html><html lang="hr" data-theme="light"><meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <title>Izmišljena povijest verzija</title><div id="root"></div><script type="module" src="/etape-oblak-student.jsx"></script>`);
          });
        },
        resolveId(source) { if (source === '/etape-oblak-student.jsx') return id; },
        load(source) { if (source === id) return fixtureEntry(); },
      }],
    });
    await server.listen();
    origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  });

  test.afterAll(async () => { await server?.close(); });
  test.afterEach(async ({ page }) => { expect(await page.pageErrors()).toEqual([]); });

  const settled = (dialog) => dialog.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));

  for (const width of [1440, 1250, 1050, 400]) {
    test(`student: što se čita, odabir, pregled prije potvrde, oznaka izvora · ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(origin + STUDENT);
      const nacrt = page.getByRole('region', { name: 'Verzije iz datoteke: Nacrt' });
      await nacrt.getByRole('button', { name: /^Uvezi povijest verzija iz OneDrivea/ }).click();
      const dialog = page.getByRole('dialog', { name: 'Povijest verzija iz oblaka' });
      await expect(dialog).toContainText('Što se čita');
      await expect(dialog).toContainText('Što se ne čita');
      expect(await page.evaluate(() => window.__calls)).not.toContain('work.cloud-imports.connect.post');
      await settled(dialog);
      await axe(page);
      if (shots) await page.screenshot({ path: join(shots, `oblak-ekran-${width}.png`), fullPage: true });

      await dialog.getByRole('button', { name: /^OneDrive/ }).click();
      await dialog.getByRole('button', { name: 'Nastavi na prijavu kod pružatelja' }).click();
      await expect(dialog.getByRole('link', { name: 'Otvori stranicu pružatelja' })).toHaveAttribute('href', 'https://lazni-pruzatelj.example/odobri');
      // The stand-in provider answers the callback: back on the page the provider is connected.
      await dialog.getByRole('button', { name: 'Zatvori' }).click();
      await nacrt.getByRole('button', { name: /^Uvezi povijest verzija iz OneDrivea/ }).click();
      await dialog.getByRole('button', { name: /^OneDrive.*povezano/ }).click();
      await dialog.getByLabel('Oznaka datoteke u oblaku').fill('izmisljena-datoteka');
      await dialog.getByRole('button', { name: 'Prikaži verzije' }).click();
      await dialog.getByRole('checkbox').nth(0).check();
      await dialog.getByRole('checkbox').nth(1).check();
      await expect(dialog.getByRole('button', { name: 'Izbriši uvezene verzije' })).toBeDisabled();
      await axe(page);
      if (shots) await page.screenshot({ path: join(shots, `oblak-odabir-${width}.png`), fullPage: true });

      await dialog.getByRole('button', { name: 'Pregledaj označene verzije' }).click();
      await expect(dialog.getByTestId('cloud-stage-previews')).toContainText('Izmišljeni odlomak o kompostiranju');
      expect(await page.evaluate(() => window.__calls)).not.toContain('work.milestone-versions.confirm.post');
      await axe(page);
      if (shots) await page.screenshot({ path: join(shots, `oblak-pregled-${width}.png`), fullPage: true });
      await dialog.getByRole('button', { name: 'Potvrdi označene verzije' }).click();
      await expect(nacrt.getByRole('status')).toHaveText('Verzije su spremljene na poslužitelju.');
      await expect(nacrt.getByText(/^Uvezeno iz oblaka: OneDrive ili SharePoint, verzija od/)).toHaveCount(2);
      await expect(page.locator('main')).not.toContainText(FORBIDDEN);
      await axe(page);
      if (shots) await page.screenshot({ path: join(shots, `oblak-popis-${width}.png`), fullPage: true });
    });
  }
});
