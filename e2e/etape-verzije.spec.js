// PROC-KT-WEB: versions of a stage brought in from a .docx or .odt file. The student uploads (a preview first, then
// "Potvrdi verziju"), sends a version for review and compares two versions; the teacher sees the same list without the
// student's buttons. Every version says "Uvezeno iz datoteke" (C-45) and nothing grades it (C-6, C-7, C-8).
// Made-up data only, on a loopback-only Vite server with a stand-in client (as predaje-prikaz.spec.js); no stack.
// After pnpm install, run:
//   DUCTURA_ETAPE_VERZIJE_FIXTURE=1 pnpm test:functional --project=chromium e2e/etape-verzije.spec.js
// With DUCTURA_SNIMKE=<folder> it also saves screenshots at 1440, 1250, 1050 and 400 px.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test, expect } from '@playwright/test';
import { axe } from './support/axe.js';

const STUDENT = '/etape-verzije/student';
const TEACHER = '/etape-verzije/nastavnik';
const FORBIDDEN = /sumnjiv|naglo|\d+\s*%|\bocjen/i;

function fixtureEntry(student) {
  return `
import '@ductura/ui/fonts.css';
import '@ductura/ui/tokens.css';
import '@/app/globals.css';
import { createRoot } from 'react-dom/client';
import { StageVersions, WorkVersions } from '@/../packages/app/src/host/shared/milestone-versions/StageVersions';

const W = '6f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f';
const M1 = '7a2e4d63-9d2b-4c8f-8e3a-1b2c3d4e5f60';
const M2 = '8b3f5e74-ae3c-4d90-9f4b-2c3d4e5f6071';
const v = (versionId, milestoneId, confirmedMinute, sharedMinute = null) => ({ versionId, milestoneId, source: 'import',
  evidenceKind: 'imported', fileFormat: 'docx', rawByteLength: 900, confirmedMinute, sharedMinute });
const versions = [
  v('ad5b7096-c05e-4fb2-9b6d-4e5f60718293', M1, '2026-12-08T10:15:00.000Z', ${student ? 'null' : "'2026-12-08T10:20:00.000Z'"}),
  v('9c4a6f85-bf4d-4ea1-8a5c-3d4e5f607182', M1, '2026-12-07T09:00:00.000Z', '2026-12-07T09:10:00.000Z'),
];
window.__calls = [];
const ok = (body, status = 200) => ({ ok: true, status, body });
const call = async (id, input) => {
  window.__calls.push(id);
  if (id === 'work.milestone-versions.get') return ok({ versions });
  if (id === 'work.milestone-versions.post') return ok({ versionId: 'be6c81a7-d16f-4ac3-8c7e-5f6071829304', milestoneId: input.params.milestoneId,
    fileFormat: 'docx', contentSha256: 'b'.repeat(64), content: { nodes: [
      { type: 'heading', level: 1, children: [{ text: 'Izmišljeni naslov' }] },
      { type: 'paragraph', children: [{ text: 'Izmišljeni odlomak o kompostiranju.' }] } ] } }, 201);
  if (id === 'work.milestone-versions.confirm.post') {
    versions.unshift(v(input.params.versionId, input.params.milestoneId, '2026-12-09T08:00:00.000Z'));
    return ok({ versionId: input.params.versionId, confirmedMinute: '2026-12-09T08:00:00.000Z' });
  }
  if (id === 'work.milestone-versions.share.post') {
    const found = versions.find((x) => x.versionId === input.params.versionId);
    found.sharedMinute = '2026-12-09T08:05:00.000Z';
    return ok({ versionId: found.versionId, sharedMinute: found.sharedMinute });
  }
  if (id === 'work.milestone-versions.compare.get') return ok({ from: input.query.from, to: input.query.to, blocks: [
    { kind: 'paragraph', change: 'unchanged', text: 'Kompost nastaje razgradnjom organske tvari.' },
    { kind: 'paragraph', change: 'removed', text: 'Stari odlomak o temperaturi.' },
    { kind: 'paragraph', change: 'added', text: 'Novi odlomak o vlazi i temperaturi.' } ] });
  return { ok: false, status: 404, code: 'not_found' };
};
const stage = (id, title) => <li key={id}><h3>{title}</h3><StageVersions milestoneId={id} stage={title} /></li>;
createRoot(document.getElementById('root')).render(<main className="page"><h1>${student ? 'Etape rada' : 'Međurokovi'}</h1>
  <WorkVersions documentId={W} call={call} student={${student}}>
    <ul>{stage(M1, 'Nacrt')}{stage(M2, 'Literatura')}</ul>
  </WorkVersions></main>);
`;
}

if (process.env.DUCTURA_ETAPE_VERZIJE_FIXTURE === '1') test.describe('PROC-KT-WEB · verzije etapa s izmišljenim podacima', () => {
  test.describe.configure({ timeout: 90_000 });
  let server;
  let origin;
  const shots = process.env.DUCTURA_SNIMKE;

  test.beforeAll(async () => {
    const catalog = new URL('../catalog/', import.meta.url);
    const vite = await import(pathToFileURL(createRequire(new URL('package.json', catalog)).resolve('vite')).href);
    const pages = { [STUDENT]: true, [TEACHER]: false };
    const moduleOf = (path) => `/etape-verzije-${pages[path] ? 'student' : 'nastavnik'}.jsx`;
    const ids = Object.fromEntries(Object.keys(pages).map((path) => [
      vite.normalizePath(fileURLToPath(new URL(moduleOf(path).slice(1), catalog))), pages[path]]));
    server = await vite.createServer({
      root: fileURLToPath(catalog),
      resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
      server: { host: '127.0.0.1', port: 0, ws: false, watch: null, fs: { strict: false } },
      plugins: [{
        name: 'etape-verzije-fixture',
        configureServer({ middlewares }) {
          middlewares.use((request, response, next) => {
            if (!(request.url in pages)) return next();
            response.setHeader('Content-Type', 'text/html; charset=utf-8');
            response.end(`<!doctype html><html lang="hr" data-theme="light"><meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <title>Izmišljene verzije etapa</title><div id="root"></div><script type="module" src="${moduleOf(request.url)}"></script>`);
          });
        },
        resolveId(id) {
          const path = Object.keys(pages).find((p) => moduleOf(p) === id);
          if (path) return Object.keys(ids).find((key) => key.endsWith(id.slice(1)));
        },
        load(id) { if (id in ids) return fixtureEntry(ids[id]); },
      }],
    });
    await server.listen();
    origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  });

  test.afterAll(async () => { await server?.close(); });
  test.afterEach(async ({ page }) => { expect(await page.pageErrors()).toEqual([]); });

  for (const width of [1440, 1250, 1050, 400]) {
    test(`student: učitavanje s pregledom, slanje i usporedba · ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(origin + STUDENT);
      const nacrt = page.getByRole('region', { name: 'Verzije iz datoteke: Nacrt' });
      await expect(nacrt.getByText('Uvezeno iz datoteke', { exact: true })).toHaveCount(2);
      await expect(page.getByRole('region', { name: 'Verzije iz datoteke: Literatura' })).toContainText('Za ovu etapu nema verzija iz datoteke.');
      await expect(nacrt).toContainText('Slanje se ne može povući.');
      await axe(page);
      if (shots) await page.screenshot({ path: join(shots, `student-${width}.png`), fullPage: true });

      await nacrt.locator('input[type=file]').setInputFiles({ name: 'izmisljeno.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('izmišljeno') });
      const dialog = page.getByRole('dialog', { name: 'Pregled verzije prije potvrde' });
      await expect(dialog).toContainText('Izmišljeni odlomak o kompostiranju.');
      expect(await page.evaluate(() => window.__calls)).not.toContain('work.milestone-versions.confirm.post');
      // The dialog fades in; axe must read its settled colours, not a mid-fade blend.
      await dialog.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
      await axe(page);
      if (shots) await page.screenshot({ path: join(shots, `student-pregled-${width}.png`), fullPage: true });
      await dialog.getByRole('button', { name: 'Potvrdi verziju' }).click();
      await expect(nacrt.getByRole('status')).toHaveText('Verzija je spremljena na poslužitelju.');
      await expect(nacrt.getByText('Uvezeno iz datoteke', { exact: true })).toHaveCount(3);

      await nacrt.getByRole('button', { name: /^Pošalji na pregled verziju etape Nacrt, učitanu 9\. 12\. 2026\./ }).click();
      await expect(nacrt.getByRole('status')).toHaveText('Verzija je poslana na pregled.');

      await nacrt.getByRole('button', { name: 'Usporedi', exact: true }).click();
      await expect(nacrt.locator('ins')).toContainText('Novi odlomak o vlazi i temperaturi.');
      await expect(nacrt.locator('del')).toContainText('Stari odlomak o temperaturi.');
      await expect(page.locator('main')).not.toContainText(FORBIDDEN);
      await axe(page);
      if (shots) await page.screenshot({ path: join(shots, `student-usporedba-${width}.png`), fullPage: true });
    });

    test(`nastavnik: isti popis bez studentskih gumba, usporedba tek na klik · ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(origin + TEACHER);
      const nacrt = page.getByRole('region', { name: 'Verzije iz datoteke: Nacrt' });
      await expect(nacrt.getByText('Uvezeno iz datoteke', { exact: true })).toHaveCount(2);
      await expect(page.getByRole('button', { name: /^Učitaj verziju/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Pošalji na pregled/ })).toHaveCount(0);
      await expect(page.getByRole('region', { name: 'Verzije iz datoteke: Literatura' })).toContainText('Za ovu etapu nema verzija poslanih na pregled.');
      // The list and the source of each version (C-45); the teacher writes nothing.
      expect(await page.evaluate(() => [...new Set(window.__calls)])).toEqual(['work.milestone-versions.get', 'work.milestone-versions.cloud-source.get']);
      await axe(page);
      await nacrt.getByRole('button', { name: 'Usporedi', exact: true }).click();
      await expect(nacrt.locator('ins')).toContainText('Novi odlomak o vlazi i temperaturi.');
      await expect(page.locator('main')).not.toContainText(FORBIDDEN);
      await axe(page);
      if (shots) await page.screenshot({ path: join(shots, `nastavnik-${width}.png`), fullPage: true });
    });
  }
});
