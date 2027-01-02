import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { expect, test, type Locator, type Page, type Request } from '@playwright/test';

import { openZip } from '../../packages/app/src/host/editor/sheet-import/zip';
import { app, webOrigin } from './stog';
import { UNCONFIRMED_V2, describePageOnFailure, dismissGuide, signInDemoStudent, signInThroughPreloader } from './student';
import { createFreshAssignment, enrolAndStartWork, int03Names } from './svjez-zadatak';

describePageOnFailure();

// 5-M22 and A08 on the real stack: one submitted revision everywhere. The server confirms V1, a newer V2 stays on the
// device, the student submits V1. The receipt, what the teacher opens, the ZIP the teacher downloads and the package the
// student exports must all hold V1, and a V2 that reaches the server late must not change it. Invented data only.

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

/** Follows a download link of the page and opens the ZIP the browser saved. */
async function downloadZip(page: Page, link: Locator) {
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return openZip(new Uint8Array(await readFile(await download.path())));
}

test('izvoz predane verzije: potvrda, nastavnik, ZIP predaja i studentov paket nose istu reviziju, a novija lokalna ne ulazi', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const runId = randomUUID();
  const confirmed = `Potvrđeni odlomak o kompostu za izvoz (${runId}).`;
  const newer = `${UNCONFIRMED_V2} (${runId}).`;
  const base = int03Names(new Date(), runId);
  const names = { courseName: base.courseName.replace('INT-03', '5-M22'), title: base.title.replace('INT-03', '5-M22') };
  const commitUrl = `${webOrigin}/api/v1/evidence/commit`;
  const editor = page.getByRole('textbox', { name: 'Tekst rada', exact: true });
  const status = page.locator('footer[aria-label="Stanje rada"] [data-tone]').first();
  const writeParagraph = async (text: string) => {
    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText(text);
  };

  const teacher = await browser.newContext({ baseURL: webOrigin });
  try {
    const teacherPage = await teacher.newPage();
    const { assignmentId, code } = await test.step('Nastavnik stvara zadatak ovog pokretanja', async () => {
      await signInThroughPreloader(teacherPage, 'demo-teacher');
      return createFreshAssignment(teacherPage, {
        ...names, workType: 'seminar_paper', aiPolicy: 'partially_allowed', aiPurposes: ['proofreading'],
      });
    });

    await test.step('Student piše V1, a poslužitelj je potvrđuje', async () => {
      await signInDemoStudent(page);
      await enrolAndStartWork(page, code, assignmentId);
      await dismissGuide(page);
      await writeParagraph(confirmed);
      await expect(status).toHaveText('Spremljeno na poslužitelju', { timeout: 30_000 });
    });

    const late = await test.step('Novija V2 ostaje na uređaju: njezino spremanje ne stiže do poslužitelja', async () => {
      const held: Request[] = [];
      await page.route(commitUrl, (route) => { held.push(route.request()); });
      await writeParagraph(newer);
      const withV2 = () => held.find((request) => {
        const document = request.postDataJSON()?.document;
        return typeof document === 'string' && Buffer.from(document, 'base64').toString('utf8').includes(newer);
      });
      await expect.poll(() => withV2() !== undefined, { timeout: 30_000 }).toBe(true);
      const request = withV2()!;
      const own = Object.entries(request.headers()).filter(([name]) => name === 'content-type' || name.startsWith('ductus-'));
      return { body: request.postData()!, headers: Object.fromEntries(own) };
    });

    const receipt = await test.step('Student predaje potvrđenu V1', async () => {
      await page.getByRole('banner', { name: 'Zadatak i prikaz' }).getByRole('link', { name: /^Predaj rad/ }).click();
      const checks = page.getByRole('dialog', { name: 'Predaj rad', exact: true });
      await checks.getByRole('button', { name: 'Spremi izjavu' }).click();
      const box = checks.getByRole('checkbox', { name: 'Potvrđujem izjavu' });
      await expect(box).toBeEnabled();
      await box.click();
      await expect(box).toBeChecked();
      await checks.getByRole('button', { name: 'Potvrdi predaju', exact: true }).click();
      await page.getByRole('dialog', { name: 'Predati rad?', exact: true }).getByRole('button', { name: 'Predaj rad', exact: true }).click();
      const keepConfirmed = page.getByRole('button', { name: /^Predaj potvrđenu verziju V\d+$/ });
      const [answer] = await Promise.all([
        page.waitForResponse((response) => response.url() === `${webOrigin}/api/v1/submission/v4` && response.request().method() === 'POST'),
        keepConfirmed.click(),
      ]);
      expect(answer.status()).toBe(200);
      await expect(page.getByRole('heading', { name: /^Predano / })).toBeVisible();
      return (await answer.json()).receipt;
    });
    const { documentId, revision, artifactSha256 } = receipt.payload;

    await test.step('V2 koja stigne nakon predaje ne mijenja predanu reviziju', async () => {
      await page.unroute(commitUrl);
      // Sent as the app sends it, with its own headers, so the refusal is about the submitted work and nothing else.
      const refused = await page.evaluate(async ({ body, headers }) => {
        const response = await fetch('/api/v1/evidence/commit', { method: 'POST', headers, body });
        return { status: response.status, body: await response.json().catch(() => null) };
      }, late);
      expect(refused, 'zakašnjelo spremanje').toEqual({ status: 409, body: { status: 'not_accepting' } });
      const opened = await page.request.post('/api/v1/evidence/open', {
        headers: { origin: webOrigin, 'content-type': 'application/json', 'ductus-protocol': '1' }, data: { assignmentId },
      });
      await expect(opened).toBeOK();
      expect(await opened.json()).toMatchObject({ submitted: true, currentRevision: revision, documentHash: artifactSha256 });
    });

    await test.step('Nastavnik otvara točno predani tekst', async () => {
      const [live] = await Promise.all([
        teacherPage.waitForResponse((response) => response.url() === `${webOrigin}/api/v1/teacher/works/${documentId}/live`, { timeout: 30_000 }),
        teacherPage.goto(app(`/nastavnik/rad/${documentId}`)),
      ]);
      expect(live.status()).toBe(200);
      expect(live.headers()['ductus-live-state']).toBe('submitted');
      expect(sha256(await live.body())).toBe(artifactSha256);
    });

    await test.step('Nastavnik preuzima ZIP predaja: DOCX nosi V1, a uz njega je potvrda', async () => {
      await teacherPage.goto(app(`/nastavnik/zadatak/${assignmentId}/predaje`));
      await teacherPage.getByRole('group', { name: 'Oblik predanog rada' }).getByRole('radio', { name: 'DOCX' }).check();
      await teacherPage.getByRole('button', { name: 'Preuzmi sve predaje', exact: true }).click();
      const zip = await downloadZip(teacherPage, teacherPage.getByRole('link', { name: 'Preuzmi ZIP datoteku', exact: true }));
      const works = zip.names.filter((name) => name.endsWith('.docx'));
      expect(works, 'jedan predani rad').toHaveLength(1);
      expect(zip.names.filter((name) => name.endsWith('-potvrda.pdf'))).toHaveLength(1);
      const docx = (await zip.read(works[0]!))!;
      expect(new TextDecoder().decode((await zip.read('otisci.sha256'))!)).toContain(`${sha256(docx)}  ${works[0]}\n`);
      const xml = new TextDecoder().decode((await openZip(docx).read('word/document.xml'))!);
      const text = [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((run) => run[1]).join('');
      expect(text).toContain(confirmed);
      expect(text).not.toContain(UNCONFIRMED_V2);
    });

    await test.step('Student izvozi paket s potvrde: isti tekst i ista potvrda', async () => {
      await page.getByRole('link', { name: 'Izvoz za portfelj', exact: true }).click();
      const entry = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: names.title, exact: true }) });
      await entry.getByRole('button', { name: 'Preuzmi provjerljivi paket', exact: true }).click();
      const zip = await downloadZip(page, entry.getByRole('link', { name: 'Preuzmi paket', exact: true }));
      expect(JSON.parse(new TextDecoder().decode((await zip.read('potvrda.json'))!))).toEqual(receipt);
      const work = (await zip.read('rad.json'))!;
      expect(sha256(work)).toBe(artifactSha256);
      expect(new TextDecoder().decode(work)).toContain(confirmed);
      expect(new TextDecoder().decode(work)).not.toContain(UNCONFIRMED_V2);
    });
  } finally {
    await teacher.close();
  }
});
