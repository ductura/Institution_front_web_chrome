import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { expect, test, type Page } from '@playwright/test';

import { readZip } from '../../packages/lekta/src/repair/zip-codec';
import { n09Messages } from '../../packages/app/src/host/teacher/n09/messages.hr';
import { messagesHr as t } from '../../src/lib/i18n/messages.hr';
import { describePageOnFailure, dismissGuide, signInDemoStudent, signInThroughPreloader } from './student';
import { app, webOrigin } from './stog';
import { createFreshAssignment, enrolAndStartWork } from './svjez-zadatak';

describePageOnFailure();

// The whole way of a work with tables, figures and a formula on invented data: paste, chart, picture, formula, save,
// reload, Word, PDF, submission, then the teacher's view of the submitted work and its replay.

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const TABLE_TITLE = 'Masa komposta po mjesecima';
const PICTURE_TITLE = 'Ogledni vrt';

async function paste(page: Page, html: string, text: string) {
  await page.getByRole('textbox', { name: 'Tekst rada', exact: true }).evaluate((element, data) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/html', data.html);
    clipboardData.setData('text/plain', data.text);
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  }, { html, text });
}

async function docxParts(path: string) {
  const parts = await readZip(await readFile(path));
  const xml = parts.find((part) => part.name === 'word/document.xml');
  expect(xml, 'word/document.xml').toBeTruthy();
  return { xml: new TextDecoder().decode(xml!.data), names: parts.map((part) => part.name) };
}

async function pdfText(path: string) {
  const require = createRequire(resolve('src/components/package.json'));
  const pdfjs = await import(pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href);
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await readFile(path)) }).promise;
  let text = '';
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const content = await (await pdf.getPage(number)).getTextContent();
    text += `${content.items.map((item: { str?: string }) => item.str ?? '').join(' ')}\n`;
  }
  return text.replace(/\s+/gu, ' ');
}

/** From a click in the opening paragraph: a click in the middle of the sheet would choose a figure, and the next block would take its place. */
async function caretAtEnd(page: Page) {
  await page.getByText('Uvodni odlomak o oglednom vrtu.').click();
  await page.keyboard.press('Control+End');
}

/** The export window, through "Pronađi alat"; a phone keeps it in the drawer "Sadržaj i alati". */
async function openExport(page: Page) {
  const find = page.getByRole('button', { name: 'Pronađi alat' });
  if (!await find.isVisible()) await page.getByRole('button', { name: 'Sadržaj i alati' }).click();
  await find.click();
  await page.keyboard.insertText('Izvoz rada');
  await page.keyboard.press('Enter');
  const window = page.getByRole('dialog', { name: 'Izvoz rada' });
  // A narrow screen shows the tool first, with its own button.
  const choose = page.getByRole('button', { name: 'Odaberi oblik' });
  await expect(window.or(choose)).toBeVisible();
  if (await choose.isVisible()) await choose.click();
  return window;
}

/** "Umetni" on a wide screen; on a phone the same items are found through "Svi alati i naredbe". */
async function insert(page: Page, name: string) {
  const wide = page.getByRole('button', { name: 'Umetni', exact: true });
  if (await wide.isVisible()) {
    await wide.click();
    await page.getByRole('dialog', { name: 'Umetni' }).getByRole('button', { name, exact: true }).click();
    return;
  }
  await page.getByRole('button', { name: 'Svi alati i naredbe' }).click();
  const tools = page.getByRole('dialog', { name: 'Svi alati' });
  await tools.getByRole('option', { name, exact: true }).click();
  // A narrow screen shows the tool first, with its own button.
  await tools.getByRole('complementary', { name }).getByRole('button', { name: /^Umetni/u }).click();
}

/** What the sheet and the teacher's view must both show, with the same numbers. */
async function expectWork(root: ReturnType<Page['getByRole']>, mass: string) {
  for (const value of [TABLE_TITLE, mass, '14,25', PICTURE_TITLE, 'Izvor: izrada autora']) await expect(root).toContainText(value);
  await expect(root.locator('.katex')).not.toHaveCount(0);
}

/** The writing sheet numbers tables and pictures. The read-only views do not yet (only the student's sheet writes them). */
async function expectNumbers(root: ReturnType<Page['getByRole']>) {
  for (const value of ['Tablica 1.', 'Slika 1.', `Slika 2. ${PICTURE_TITLE}`]) await expect(root).toContainText(value);
}

test('tablica, graf, slika i formula ostaju isti kroz spremanje, izvoz, predaju, nastavnički pogled i reprodukciju', async ({ page, browser }, testInfo) => {
  test.setTimeout(240_000);
  page.setDefaultTimeout(30_000);
  const run = randomUUID().slice(0, 8);
  const editor = page.getByRole('textbox', { name: 'Tekst rada', exact: true });
  const saved = page.locator('footer[aria-label="Stanje rada"] [data-tone]').first();
  const teacher = await browser.newContext({ baseURL: webOrigin });
  try {
    const teacherPage = await teacher.newPage();
    await signInThroughPreloader(teacherPage, 'demo-teacher');
    const { assignmentId, code } = await createFreshAssignment(teacherPage, {
      courseName: `Ogledni kolegij tablica ${run}`, title: `Ogledni rad s tablicom ${run}`, workType: 'seminar_paper',
    });
    const tools = await teacherPage.evaluate(async (id) => (await fetch(`/api/v1/teacher/assignments/${id}/profile-tools`, {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tools: ['formula'] }),
    })).status, assignmentId);
    expect(tools, 'Nastavnik uključuje formule').toBe(200);

    await signInDemoStudent(page);
    const workPath = await enrolAndStartWork(page, code, assignmentId);
    await dismissGuide(page);

    await test.step('Tablica iz Excela, graf iz nje, slika s opisom i formula', async () => {
      await editor.click();
      await page.keyboard.insertText('Uvodni odlomak o oglednom vrtu.');
      await page.keyboard.press('Enter');
      await paste(page,
        '<table><tr><td>Mjesec</td><td>Masa kg</td></tr><tr><td>Siječanj</td><td>12,5</td></tr><tr><td>Veljača</td><td>14,25</td></tr></table>',
        'Mjesec\tMasa kg\nSiječanj\t12,5\nVeljača\t14,25');
      const cell = page.getByRole('gridcell', { name: '14,25' });
      await cell.click({ button: 'right' });
      await page.getByRole('menuitem', { name: /Naslov i izvor/ }).click();
      const caption = page.getByRole('dialog', { name: 'Natpis tablice' });
      await caption.getByRole('textbox', { name: 'Naslov tablice' }).fill(TABLE_TITLE);
      await caption.getByRole('textbox', { name: 'Izvor' }).fill('izrada autora');
      await caption.getByRole('button', { name: 'Spremi' }).click();
      await cell.click({ button: 'right' });
      await page.getByRole('menuitem', { name: /Grafikon iz tablice: stupci/ }).click();
      await expect(editor.getByRole('figure')).toHaveCount(1);

      await caretAtEnd(page);
      const chooser = page.waitForEvent('filechooser');
      await insert(page, 'Slika');
      await (await chooser).setFiles({ name: 'vrt.png', mimeType: 'image/png', buffer: PIXEL });
      const picture = page.getByRole('dialog', { name: 'Umetni sliku' });
      await picture.getByRole('textbox', { name: 'Opis i izvor ispod slike' }).fill(`${PICTURE_TITLE}. Izvor: izrada autora`);
      await picture.getByRole('textbox', { name: 'Opis slike za čitač zaslona' }).fill('Jedan piksel kao ogledna slika.');
      await picture.getByRole('button', { name: 'Umetni', exact: true }).click();
      await expect(editor.getByRole('figure')).toHaveCount(2);

      await caretAtEnd(page);
      await insert(page, 'Formula');
      const formula = page.getByRole('dialog', { name: 'Formula', exact: true });
      await formula.getByText('Napišite ili ispravite zapis sami').click();
      await formula.getByRole('textbox').fill('m = 12{,}5 + 14{,}25');
      await formula.getByRole('button', { name: 'Potvrdi' }).click();
      await expect(editor.locator('.katex')).not.toHaveCount(0);
    });

    await test.step('Spremanje, osvježavanje i popisi', async () => {
      await expect(saved).toHaveText('Spremljeno na poslužitelju', { timeout: 30_000 });
      await page.reload();
      await expect(editor).toBeEditable({ timeout: 30_000 });
      await dismissGuide(page);
      await expectWork(editor, '12,5');
      await expectNumbers(editor);
      const main = page.getByRole('main');
      await expect(main).toContainText('Popis tablica');
      await expect(main).toContainText('Popis slika');
    });

    await test.step('Izmjena tablice ulazi u spremljeni rad', async () => {
      await page.getByRole('gridcell', { name: '12,5' }).click();
      await page.keyboard.press('End');
      await page.keyboard.press('Backspace');
      await page.keyboard.insertText('75');
      await expect(page.getByRole('gridcell', { name: '12,75' })).toBeVisible();
      await expect(saved).toHaveText('Spremljeno na poslužitelju', { timeout: 30_000 });
    });

    await test.step('Word', async () => {
      // The status bar with "Preuzmi kao Word" is only on a wide screen.
      const direct = page.getByRole('button', { name: 'Preuzmi kao Word' });
      const button = await direct.isVisible() ? direct : (await openExport(page)).getByRole('button', { name: /^Word dokument/u });
      const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
      const path = testInfo.outputPath('rad.docx');
      await download.saveAs(path);
      const { xml, names } = await docxParts(path);
      for (const value of [TABLE_TITLE, '12,75', '14,25', 'Tablica', PICTURE_TITLE, 'Slika']) expect(xml).toContain(value);
      expect(xml, 'formula u Wordu').toContain('<m:oMath');
      expect(xml).toContain('<w:tbl>');
      expect(names.filter((name) => name.startsWith('word/media/')).length).toBeGreaterThanOrEqual(2);
    });

    await test.step('PDF iz spremljene verzije', async () => {
      await (await openExport(page)).getByRole('button', { name: /^Ispis i PDF/u }).click();
      const preview = page.getByRole('dialog', { name: 'Pregled ispisa' });
      await preview.getByRole('button', { name: 'Prikaži PDF' }).click();
      // The PDF needs a converter (Gotenberg), which the local stack starts only on request. Without it the window
      // must say so; with DUCTURA_PDF_RENDERER_ORIGIN the document itself is checked.
      if (!process.env.DUCTURA_PDF_RENDERER_ORIGIN) {
        await expect(preview.getByRole('alert')).toContainText('PDF trenutačno nije dostupan', { timeout: 60_000 });
        await page.keyboard.press('Escape');
        return;
      }
      await expect(preview.locator('figure[data-pdf-page="1"] canvas')).toBeVisible({ timeout: 60_000 });
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        preview.getByRole('button', { name: 'Preuzmi PDF' }).click(),
      ]);
      const path = testInfo.outputPath('rad.pdf');
      await download.saveAs(path);
      const text = await pdfText(path);
      for (const value of [TABLE_TITLE, '12,75', '14,25', 'Tablica 1', PICTURE_TITLE, 'Slika 2']) expect(text).toContain(value);
      await page.keyboard.press('Escape');
    });

    const documentId = await test.step('Predaja', async () => {
      // On a narrow screen the drawer "Sadržaj i alati" is still open after the export.
      const close = page.getByRole('button', { name: 'Zatvori panel' });
      if (await close.isVisible()) await close.click();
      await page.getByRole('banner', { name: 'Zadatak i prikaz' }).getByRole('link', { name: /^Predaj rad/ }).click();
      const declaration = page.getByRole('dialog', { name: 'Predaj rad', exact: true });
      // The picture's "Izvor:" is its source, so only the chart can still be named for a missing description.
      await expect(declaration.getByText('Slike bez izvora')).toHaveCount(0);
      await declaration.getByRole('button', { name: 'Spremi izjavu' }).click();
      await expect(declaration.getByText('Izjava o pomoći je spremljena na poslužitelju.')).toBeVisible();
      const confirmed = declaration.getByRole('checkbox', { name: 'Potvrđujem izjavu' });
      await confirmed.click();
      await expect(confirmed).toBeChecked();
      await declaration.getByRole('button', { name: 'Potvrdi predaju', exact: true }).click();
      await page.getByRole('dialog', { name: 'Predati rad?', exact: true }).getByRole('button', { name: 'Predaj rad', exact: true }).click();
      await expect.poll(async () => (await (await page.request.get(`/api/v1/student/assignments/${assignmentId}/submission`)).json())?.state,
        { timeout: 30_000 }).toBe('potvrdeno');
      const submission = await (await page.request.get(`/api/v1/student/assignments/${assignmentId}/submission`)).json();
      return submission.receipt.payload.documentId as string;
    });
    expect(workPath).toContain(assignmentId);

    const teacherWork = app(`/nastavnik/rad/${encodeURIComponent(documentId)}`);
    await test.step('Nastavnik otvara predani rad', async () => {
      await teacherPage.goto(teacherWork);
      const document = teacherPage.getByRole('document', { name: t.liveView.documentLabel });
      await expect(document).toContainText('Uvodni odlomak o oglednom vrtu.', { timeout: 60_000 });
      await expect(document).not.toContainText('Slika se učitava', { timeout: 30_000 });
      await teacherPage.screenshot({ path: testInfo.outputPath('nastavnik.png'), fullPage: true });
      await expectWork(document, '12,75');
    });

    await test.step('Reprodukcija pokazuje izmijenjenu tablicu', async () => {
      await teacherPage.goto(`${teacherWork}/reprodukcija`);
      await expect(teacherPage.getByText(n09Messages.loading, { exact: true })).toHaveCount(0, { timeout: 30_000 });
      await teacherPage.getByRole('button', { name: n09Messages.popOpen }).click();
      await expect(teacherPage.getByRole('group', { name: n09Messages.controlsLabel, exact: true })).toBeVisible({ timeout: 30_000 });
      await expect(teacherPage.getByText(n09Messages.error, { exact: true })).toHaveCount(0);
      await teacherPage.screenshot({ path: testInfo.outputPath('reprodukcija.png'), fullPage: true });
      // The change record (on a narrow screen behind a tab): the pasted table, then the edit of one cell (a deletion and the new digits).
      await expect(teacherPage.getByText('Mjesec Masa kg Siječanj 12,5 Veljača 14,25').first()).toBeAttached();
      await expect(teacherPage.getByText('75', { exact: true }).first()).toBeAttached();
    });
  } finally {
    await teacher.close();
  }
});
