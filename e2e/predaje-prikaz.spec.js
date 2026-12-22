// ED-PREDAJE-PRIKAZ: /nastavnik/zadatak/[id]/predaje: the list of submissions links to the work
// (/nastavnik/rad/[id]), the student's name is shown, and an opened version shows its citations,
// footnotes and literature as they are, never "[navod]" or "[bilješka]". axe at 1250 and 400 px.
// Made-up data only, on a loopback-only Vite server (as nastavnik-val5.spec.js); the real stack is not needed.
// After pnpm install, set DUCTURA_PREDAJE_FIXTURE=1 and run:
//   DUCTURA_PREDAJE_FIXTURE=1 pnpm test:functional --project=chromium e2e/predaje-prikaz.spec.js
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test, expect } from '@playwright/test';
import { axe } from './support/axe.js';

const PAGE = '/nastavnik/zadatak/izmisljeni-zadatak/predaje';
const WORK = 'izmisljeni-rad-0001';
const SOURCE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const NAME_A = 'Ogledna Studentica';
const NAME_B = 'Ogledni Student';

function fixtureEntry() {
  return `
import '@ductura/ui/fonts.css';
import '@ductura/ui/tokens.css';
import '@/app/globals.css';
import { createRoot } from 'react-dom/client';
import TeacherSubmissions from '@/../packages/app/src/host/teacher/submissions/TeacherSubmissions';

const text = (value) => ({ type: 'text', text: value, marks: [] });
const document4 = JSON.stringify({
  schemaVersion: 4,
  sources: [{ id: '${SOURCE}', type: 'book', authors: [{ kind: 'person', family: 'Oglednić', given: 'Ivo' }],
    year: 2019, title: 'Ogledna knjiga o kompostu', place: 'Zagreb', publisher: 'Ogledna naklada' }],
  nodes: [{ type: 'paragraph', id: 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001', children: [
    text('Kompost je koristan'), { type: 'citation', sourceId: '${SOURCE}', locator: '12' },
    text(' i jednostavan.'), { type: 'footnote', text: 'Ogledna bilješka o kompostu.' },
  ] }],
});
const rows = [
  { studentId: '5e4d3c2b-1a09-4f8e-8d7c-6b5a4f3e2d01', documentId: '${WORK}', revision: 3, late: false, requestedMinute: '2026-12-15T21:30:00.000Z' },
  { studentId: '5e4d3c2b-1a09-4f8e-8d7c-6b5a4f3e2d02', documentId: null, revision: 1, late: true, requestedMinute: null },
];
const port = {
  list: async () => ({ kind: 'ready', rows }),
  open: async (_assignmentId, studentId) => {
    const row = rows.find((r) => r.studentId === studentId);
    return { kind: 'ready', version: { studentId, revision: row.revision, late: row.late, document: document4 } };
  },
};
createRoot(document.getElementById('root')).render(<main className="page"><h1>Predaje zadatka</h1>
  <TeacherSubmissions port={port} assignmentId="izmisljeni-zadatak"
    names={{ '5e4d3c2b-1a09-4f8e-8d7c-6b5a4f3e2d01': '${NAME_A}', '5e4d3c2b-1a09-4f8e-8d7c-6b5a4f3e2d02': '${NAME_B}' }}
    workHref={(id) => '/nastavnik/rad/' + encodeURIComponent(id)} /></main>);
`;
}

if (process.env.DUCTURA_PREDAJE_FIXTURE === '1') test.describe('ED-PREDAJE-PRIKAZ · predaje s oglednim podacima', () => {
  test.describe.configure({ timeout: 90_000 });
  let server;
  let origin;

  test.beforeAll(async () => {
    const catalog = new URL('../catalog/', import.meta.url);
    const vite = await import(pathToFileURL(createRequire(new URL('package.json', catalog)).resolve('vite')).href);
    const modulePath = '/predaje-fixture.jsx';
    const moduleId = vite.normalizePath(fileURLToPath(new URL('predaje-fixture.jsx', catalog)));
    server = await vite.createServer({
      root: fileURLToPath(catalog),
      resolve: { alias: {
        // The paths of tsconfig.json that the shared editor modules use.
        '@/domain/document': fileURLToPath(new URL('../packages/editor-core/src/document/document', import.meta.url)),
        '@/domain/citation': fileURLToPath(new URL('../packages/editor-core/src/document/citation', import.meta.url)),
        '@/domain/json': fileURLToPath(new URL('../packages/editor-core/src/document/json', import.meta.url)),
        '@/domain/collaboration': fileURLToPath(new URL('../packages/editor-core/src/document/collaboration', import.meta.url)),
        '@/domain/forensics': fileURLToPath(new URL('../packages/editor-core/src/document/forensics', import.meta.url)),
        '@': fileURLToPath(new URL('../src', import.meta.url)),
      } },
      server: { host: '127.0.0.1', port: 0, ws: false, watch: null, fs: { strict: false } },
      plugins: [{
        name: 'predaje-fixture',
        configureServer({ middlewares }) {
          middlewares.use((request, response, next) => {
            if (request.url !== PAGE) return next();
            response.setHeader('Content-Type', 'text/html; charset=utf-8');
            response.end(`<!doctype html><html lang="hr" data-theme="light"><meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <title>Ogledne predaje</title><div id="root"></div><script type="module" src="${modulePath}"></script>`);
          });
        },
        resolveId(id) { if (id === modulePath) return moduleId; },
        load(id) { if (id === moduleId) return fixtureEntry(); },
      }],
    });
    await server.listen();
    origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  });

  test.afterAll(async () => { await server?.close(); });
  test.afterEach(async ({ page }) => { expect(await page.pageErrors()).toEqual([]); });

  for (const width of [1250, 400]) {
    test(`popis vodi na rad, a predana verzija prikazuje navode · ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(origin + PAGE);
      await expect(page.getByText(NAME_A, { exact: true })).toBeVisible();
      // The row with a work links to it; the row without one has no link.
      await expect(page.getByRole('link')).toHaveCount(1);
      await expect(page.getByRole('link', { name: `Otvori rad: ${NAME_A}` })).toHaveAttribute('href', `/nastavnik/rad/${WORK}`);
      await axe(page);
      await page.getByRole('button', { name: `Otvori verziju: ${NAME_A}` }).click();
      const version = page.getByRole('region', { name: /Predana verzija/ });
      await expect(version).toContainText('Oglednić');
      await expect(version.locator('sup[data-atom="footnote"]')).toHaveText('1');
      await expect(version.getByRole('region', { name: 'Bilješke' })).toContainText('Ogledna bilješka o kompostu.');
      await expect(version.getByRole('region', { name: 'Literatura' })).toContainText('Ogledna knjiga o kompostu');
      await expect(version).not.toContainText('[navod]');
      await expect(version).not.toContainText('[bilješka]');
      await axe(page);
    });
  }
});
