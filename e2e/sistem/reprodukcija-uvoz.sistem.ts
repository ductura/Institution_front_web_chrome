import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';

import { chipOf, editorOf, SYNCED } from './mreza-pomocnici';
import { app, demoTeacherHome, serverRoot, webOrigin } from './stog';
import { expectDemoSession, signInThroughPreloader, signInUnenrolledStudent } from './student';
import { createFreshAssignment, enrolFirstCourseAndStartWork } from './svjez-zadatak';

// The two lines of the server's synthetic DOCX corpus, also printed by Chromium.
const imported = [
  'Ovo je izmišljeni ulomak o sintetičkom istraživanju.',
  'Drugi odlomak, također izmišljen, bez stvarnih podataka.',
] as const;
const timeout = 30_000;
const saved = (page: Page) => expect(chipOf(page)).toHaveText(SYNCED, { timeout });

function waitForSave(page: Page, marker: string) {
  return page.waitForResponse(response => {
    if (!['/api/v1/evidence/commit', '/api/v1/evidence/commit/v4'].includes(new URL(response.url()).pathname)
      || response.request().method() !== 'POST' || [202, 426].includes(response.status())) return false;
    const encoded = response.request().postDataJSON().document;
    return typeof encoded === 'string' && Buffer.from(encoded, 'base64').toString('utf8').includes(marker);
  }, { timeout });
}

type RecordedEvent = { source: string; steps: unknown[] };
type Segment = { documentId: string; events: RecordedEvent[] };
async function read(page: Page, documentId: string) {
  const reply = await page.evaluate(async documentId => {
    const response = await fetch('/api/v1/evidence/replay', {
      method: 'POST', headers: { 'content-type': 'application/json', 'ductus-protocol': '1' },
      body: JSON.stringify({ documentId, from: 0 }),
    });
    return { status: response.status, body: await response.json() };
  }, documentId);
  expect(reply.status).toBe(200);
  expect(reply.body).toMatchObject({ replayFormat: 'ductus-evidence-replay-v1', from: 0, next: null });
  return reply.body;
}

async function inputFile(browser: Browser, format: 'docx' | 'pdf') {
  if (format === 'docx') return join(serverRoot(), 'tests/fixtures/docx-corpus/01-clean.docx');
  const page = await browser.newPage();
  try {
    await page.setContent('<style>p { font: 14px sans-serif; white-space: nowrap; }</style>'
      + imported.map(line => '<p>' + line + '</p>').join(''));
    return { name: 'ogledni.pdf', mimeType: 'application/pdf', buffer: await page.pdf({ format: 'A4' }) };
  } finally {
    await page.close();
  }
}

for (const format of ['docx', 'pdf'] as const) {
  test(`R-48: običan ${format.toUpperCase()} ima zaseban događaj bez oznake Studija u obje reprodukcije`, async ({ browser }) => {
    await checkImport(browser, format);
  });
}

test('R-48: potvrđeni DOCX nakon podebljanog teksta čuva raniji sadržaj i ima svoju oznaku', async ({ browser }) => {
  await checkImport(browser, 'docx', true);
});

test('R-48: uvezeni DOCX s različitim stilovima u odlomku ima jedan potvrđeni izvor', async ({ browser }) => {
  await checkImport(browser, 'docx', false, true);
});

test('R-48: naslov, citat i popis u jednom DOCX-u dijele istu potvrdu', async ({ browser }) => {
  await checkImport(browser, 'docx', false, 'blocks');
});

const runs = [
  { text: 'Ovo je ', marks: ['bold'] },
  { text: 'izmišljeni ulomak', marks: ['italic'] },
  { text: ' o sintetičkom ', marks: ['bold', 'italic'] },
  { text: 'istraživanju.', marks: [] },
];

// Reuse the server's synthetic corpus so no real document or binary fixture is committed.
async function richDocx(blocks: boolean) {
  const { SPECS, storedZip } = await import(join(serverRoot(), 'tests/fixtures/docx-corpus/generate.ts'));
  const original: [string, string][] = SPECS.find((spec: { file: string }) => spec.file === '01-clean.docx').parts;
  const xml = runs.map(({ text, marks }) => {
    const properties = marks.map(mark => mark === 'bold' ? '<w:b/>' : '<w:i/>').join('');
    return '<w:r><w:rPr>' + properties + '</w:rPr><w:t xml:space="preserve">' + text + '</w:t></w:r>';
  }).join('');
  const mixed = '<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr>' + xml + '</w:p>'
    + '<w:p><w:pPr><w:pStyle w:val="Quote"/></w:pPr><w:r><w:t>Primjer citata</w:t></w:r></w:p>'
    + '<w:p><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Točka</w:t></w:r></w:p>';
  const parts = original.map(([key, value]) => [key, key === 'word/document.xml'
    ? blocks ? value.replace(/<w:p>.*?<\/w:p>/, mixed) : value.replace(/<w:r>.*?<\/w:r>/, xml) : value]);
  return { name: 'oblikovani.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: Buffer.from(storedZip(parts)) };
}

async function checkImport(browser: Browser, format: 'docx' | 'pdf', styled = false, rich: boolean | 'blocks' = false) {
  test.setTimeout(240_000);
  const id = randomUUID().slice(0, 8);
  const before = 'Ogledni početak ' + id + '.';
  const after = ' Ogledna dopuna ' + id + '.';
  const options = { baseURL: webOrigin, viewport: { width: 1440, height: 900 } };
  const teacherContext = await browser.newContext(options);
  const studentContext = await browser.newContext(options);
  try {
    const teacher = await teacherContext.newPage();
    const student = await studentContext.newPage();
    for (const page of [teacher, student]) {
      await page.addLocatorHandler(page.getByRole('button', { name: 'Preskoči vodič', exact: true }), async skip => { await skip.click(); });
    }
    await signInThroughPreloader(teacher, 'demo-teacher');
    await expect(teacher).toHaveURL(webOrigin + demoTeacherHome);
    await expectDemoSession(teacher, 'teacher');
    const { assignmentId, code } = await createFreshAssignment(teacher, {
      courseName: 'Ogledni kolegij R-48 ' + id, title: 'Ogledni rad R-48 ' + id, importAllowed: true,
    });
    await signInUnenrolledStudent(student);
    const workPath = await enrolFirstCourseAndStartWork(student, code, assignmentId);
    await editorOf(student).click();
    if (styled) await student.keyboard.press(process.platform === 'darwin' ? 'Meta+b' : 'Control+b');
    const [initial] = await Promise.all([waitForSave(student, before), student.keyboard.insertText(before)]);
    expect(initial.status()).toBe(200);
    await saved(student);
    const first = initial.request().postDataJSON();
    if (styled) {
      const base = JSON.parse(Buffer.from(first.document, 'base64').toString('utf8'));
      expect(base.nodes[0].children[0]).toMatchObject({ type: 'text', text: before, marks: ['bold'] });
    }
    const documentId = first.documentId as string;
    const revision = (await initial.json()).revision as number;
    expect(first.segments).toHaveLength(1);
    const prefix = Buffer.from(first.segments[0], 'base64').toString('utf8');

    const workApi = '/api/v1/works/' + encodeURIComponent(documentId);
    const responses: string[] = [];
    const post = (path: string) => student.waitForResponse(response =>
      new URL(response.url()).pathname === workApi + path && response.request().method() === 'POST', { timeout })
      .then(response => {
        responses.push(path);
        return response;
      });
    await editorOf(student).focus();
    await student.keyboard.press('Control+k');
    const dialog = student.getByRole('dialog');
    await dialog.getByRole('combobox', { name: 'Pretraži naredbe' }).focus();
    await student.keyboard.type('Uvezi Word ili tekst');
    await student.keyboard.press('Enter');
    await dialog.getByLabel('Datoteka (.docx ili .pdf, do 2 MB)').setInputFiles(rich ? await richDocx(rich === 'blocks') : await inputFile(browser, format));
    const [preview] = await Promise.all([
      post('/imports'), dialog.getByRole('button', { name: 'Pregledaj uvoz' }).click(),
    ]);
    expect(preview.status()).toBe(201);
    const { importId, manifestSha256, baseRevision, content, fileFormat } = await preview.json();
    expect(fileFormat).toBe(format);
    expect(baseRevision).toBe(revision);
    expect(content.nodes).toMatchObject(rich === 'blocks' ? [
      { type: 'heading', level: 2, children: runs },
      { type: 'quote', children: [{ text: 'Primjer citata', marks: [] }] },
      { type: 'bulletItem', children: [{ text: 'Točka', marks: [] }] },
      { type: 'paragraph', children: [{ text: imported[1], marks: [] }] },
    ] : imported.map((text, i) => ({
      type: 'paragraph', children: rich && i === 0 ? runs : [{ text, marks: [] }],
    })));
    await expect(dialog.getByRole('heading', { name: 'Pregled uvoza' })).toBeVisible();
    await expect(editorOf(student)).not.toContainText(imported[0]);
    const [checkpoint, confirmation] = await Promise.all([
      post('/checkpoints'), post('/imports/' + importId + '/confirm'),
      dialog.getByRole('button', { name: 'Potvrdi uvoz' }).click(),
    ]);
    expect(responses).toEqual(['/imports', '/checkpoints', '/imports/' + importId + '/confirm']);
    expect(checkpoint.status()).toBe(200);
    expect(confirmation.status()).toBe(200);
    expect(confirmation.request().headers()['ductus-import-base']).toBe(String(revision));
    expect(confirmation.headers()['ductus-import-evidence']).toBe('m8-v1:' + manifestSha256);
    expect(confirmation.request().postDataJSON()).toEqual({ importId, manifestSha256 });
    await expect(editorOf(student)).toContainText(imported[1]);
    // Do not wait for a save between insertion and the following edit. The receipt must still have its own segment.
    await editorOf(student).focus();
    await student.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
    const [last] = await Promise.all([waitForSave(student, after.trim()), student.keyboard.insertText(after)]);
    expect(last.status()).toBe(200);
    const lastBody = await last.json();
    expect(last.request().postDataJSON().documentId).toBe(documentId);
    await saved(student);
    const versions = await student.request.get(workApi + '/versions');
    await expect(versions).toBeOK();
    expect((await versions.json()).versions.filter((v: { name?: string; revision: number }) =>
      v.name === 'Prije uvoza' && v.revision === revision)).toHaveLength(1);

    await student.reload();
    if (rich) await expect(editorOf(student).locator('strong em, em strong')).toHaveText(runs[2]!.text.trim(), { timeout });
    if (styled) await expect(editorOf(student).locator('strong').first()).toHaveText(before, { timeout });
    for (const part of [before, ...imported, after.trim()]) await expect(editorOf(student)).toContainText(part, { timeout });
    const own = await read(student, documentId);
    expect(await read(teacher, documentId)).toEqual(own);
    const segments = own.segments as string[];
    expect(segments[0]).toBe(prefix);
    const hash = createHash('sha256').update(segments.at(-1)!).digest('hex');
    expect(own.head).toEqual({ segmentCount: segments.length, segmentHash: hash });
    expect(lastBody.receipt).toMatchObject({ status: 'signed', signedReceipt: { payload: { documentId, segmentHash: hash } } });
    const events = segments.flatMap(raw => {
      const segment = JSON.parse(raw) as Segment;
      expect(segment.documentId).toBe(documentId);
      return segment.events;
    });
    const position = (text: string) => {
      const hits = events.flatMap((e, i) => JSON.stringify(e.steps).includes(text) ? [i] : []);
      expect(hits, 'jedan događaj za ' + text).toHaveLength(1);
      return hits[0]!;
    };
    const at = position(imported[1]);
    for (const part of rich ? runs.map(run => run.text) : [imported[0]]) expect(position(part)).toBe(at);
    if (rich === 'blocks') {
      expect(position('Primjer citata')).toBe(at);
      expect(position('Točka')).toBe(at);
    }
    expect(position(before)).toBeLessThan(at);
    expect(position(after.trim())).toBeGreaterThan(at);
    const insertion = events[at]!;
    expect(insertion).toMatchObject({ source: 'import', importId, importManifestSha256: manifestSha256 });
    expect(events.filter(event => event.source === 'import')).toEqual([insertion]);
    expect(JSON.parse(segments[1]!).events).toEqual([insertion]);
    // Deep links address raw steps, not event sequence numbers or displayed change numbers.
    const step = events.slice(0, at + 1).reduce((total, e) => total + e.steps.length, 0);

    for (const [page, path] of [
      [student, workPath + '/reprodukcija'],
      [teacher, app('/nastavnik/rad/' + encodeURIComponent(documentId) + '/reprodukcija')],
    ] as const) {
      await page.bringToFront();
      await page.goto(path + '?promjena=' + step);
      const player = page.locator('[data-rp-window]');
      const sheet = player.getByRole('document');
      for (const width of [1440, 360]) {
        await page.setViewportSize({ width, height: 900 });
        await page.reload();
        await expect(sheet).toBeVisible({ timeout });
        for (const part of [before, ...imported]) await expect(sheet).toContainText(part);
        if (rich === 'blocks') {
          await expect(sheet).toContainText('Primjer citata');
          await expect(sheet).toContainText('Točka');
        }
        await expect(sheet).not.toContainText(after.trim());
        const source = player.locator('[role=status]').filter({ hasText: 'izvor ove promjene' });
        await expect(source).toContainText('izvor ove promjene: uvezeno');
        await expect(source).not.toContainText('Iz Studija');
        await expect(source).toContainText('U ovom zapisu nema podataka o nastanku sadržaja prije uvoza.');
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      }
      await player.getByLabel('Položaj u zapisu').press('End');
      for (const part of [before, ...imported, after.trim()]) await expect(sheet).toContainText(part);
    }
  } finally {
    await Promise.all([teacherContext.close(), studentContext.close()]);
  }
}
