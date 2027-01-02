import { createHash, randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

import { BLOCKED, chipOf, editorOf, openWork, SYNCED } from './mreza-pomocnici';
import { app, demoTeacherHome, webOrigin } from './stog';
import { expectDemoSession, signInDemoStudent, signInThroughPreloader, signInUnenrolledStudent } from './student';
import { createFreshAssignment, enrolFirstCourseAndStartWork } from './svjez-zadatak';

const prefix = 'Dijelovi kuće.';
const server = ' Krov.';
const local = ' Zid.';
const end = ' Prozor.';
const timeout = 30_000;

async function typeAtEnd(page: Page, addition: string) {
  await page.bringToFront();
  await expect(editorOf(page)).toBeEditable({ timeout });
  await editorOf(page).click();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
  await page.keyboard.insertText(addition);
  await expect(editorOf(page)).toContainText(addition.trim());
}

function waitForCommit(page: Page, addition: string) {
  return page.waitForResponse(response => {
    const path = new URL(response.url()).pathname;
    if (!['/api/v1/evidence/commit', '/api/v1/evidence/commit/v4'].includes(path)
      || response.request().method() !== 'POST' || [202, 426].includes(response.status())) return false;
    const encoded = response.request().postDataJSON().document;
    return typeof encoded === 'string' && Buffer.from(encoded, 'base64').toString('utf8').includes(addition.trim());
  }, { timeout });
}

async function accepted(page: Page, addition: string, baseRevision: number) {
  const [response] = await Promise.all([waitForCommit(page, addition), typeAtEnd(page, addition)]);
  expect(response.status()).toBe(200);
  const request = response.request().postDataJSON();
  expect(request.baseRevision).toBe(baseRevision);
  expect(request.segments).toHaveLength(1);
  const bytes = Buffer.from(request.segments[0], 'base64');
  const segmentHash = createHash('sha256').update(bytes).digest('hex');
  const revision = baseRevision + 1;
  const documentId: string = request.documentId;
  expect(documentId).toEqual(expect.stringMatching(/\S/));
  expect(await response.json()).toMatchObject({
    status: expect.stringMatching(/^(committed|duplicate)$/), revision,
    receipt: { status: 'signed', signedReceipt: { payload: {
      documentId, revision, segmentHash, clientTransactionId: request.clientTransactionId,
    } } },
  });
  await expect(chipOf(page)).toHaveText(SYNCED, { timeout });
  return { documentId, segmentHash, segment: bytes.toString('utf8') };
}

type Saved = Awaited<ReturnType<typeof accepted>>;

async function history(page: Page, saved: Saved[]) {
  const { documentId, segmentHash } = saved[saved.length - 1]!;
  const read = await page.evaluate(async documentId => {
    const response = await fetch('/api/v1/evidence/replay', {
      method: 'POST', headers: { 'content-type': 'application/json', 'ductus-protocol': '1' },
      body: JSON.stringify({ documentId, from: 0 }),
    });
    return { status: response.status, body: await response.json() };
  }, documentId);
  expect(read.status).toBe(200);
  expect(read.body).toMatchObject({ from: 0, next: null, head: { segmentCount: saved.length, segmentHash } });
  // Every byte of every accepted segment remains, in the order signed. No rejected branch.
  expect(read.body.segments).toEqual(saved.map(item => item.segment));
  return read.body;
}

test('R-131: sukob na istoj reviziji, odluka studenta i isti potvrđeni slijed za obje uloge', async ({ browser }) => {
  test.setTimeout(240_000);
  const options = { baseURL: webOrigin, viewport: { width: 1440, height: 1000 } };
  const teacherContext = await browser.newContext(options);
  const firstContext = await browser.newContext(options);
  const secondContext = await browser.newContext(options);
  try {
    const teacher = await teacherContext.newPage();
    const first = await firstContext.newPage();
    const second = await secondContext.newPage();
    const guideOf = (page: Page) => page.getByRole('button', { name: 'Preskoči vodič', exact: true });
    const closeGuideOnSight = (page: Page) => page.addLocatorHandler(guideOf(page), async button => { await button.click(); });
    await closeGuideOnSight(teacher);
    await signInThroughPreloader(teacher, 'demo-teacher');
    await expect(teacher).toHaveURL(webOrigin + demoTeacherHome);
    await expectDemoSession(teacher, 'teacher');
    const id = randomUUID().slice(0, 8);
    const { code, assignmentId } = await createFreshAssignment(teacher, {
      courseName: 'Ogledni kolegij R-131 ' + id, title: 'Kuća R-131 ' + id,
    });
    const account = await signInUnenrolledStudent(first);
    await enrolFirstCourseAndStartWork(first, code, assignmentId);
    // The first-run guide opens 700 ms after the editor and takes the keyboard. A locator handler does not run
    // before keyboard input, so close the guide before the first typing.
    await expect(editorOf(first)).toBeEditable({ timeout });
    await guideOf(first).click({ timeout });
    await expect(guideOf(first)).toBeHidden();
    await closeGuideOnSight(first);
    const original = await accepted(first, prefix, 0);
    const { documentId } = original;

    // Tabs sharing a journal cannot race. Check the lock, then use two independent
    // browser profiles for the same student, without touching the lock or the journal.
    const sibling = await firstContext.newPage();
    await sibling.goto(first.url());
    await expect(chipOf(sibling)).toHaveText(BLOCKED, { timeout });
    await expect(editorOf(sibling)).toHaveAttribute('aria-readonly', 'true');
    await sibling.close();
    await signInDemoStudent(second, account);
    await openWork(second, assignmentId);
    await expect(editorOf(second)).toContainText(prefix);
    await secondContext.setOffline(true);
    await typeAtEnd(second, local);
    await expect(chipOf(second)).toContainText('Izvan mreže, spremljeno na uređaju', { timeout: 20_000 });
    const latest = await accepted(first, server, 1);
    expect(latest.documentId).toBe(documentId);
    const before = await history(first, [original, latest]);
    await expect(editorOf(second)).not.toContainText(server.trim());
    // Start the response timeout only when the offline journal can actually drain.
    const [refused] = await Promise.all([waitForCommit(second, local), secondContext.setOffline(false)]);
    expect(refused.request().postDataJSON()).toMatchObject({ documentId, baseRevision: 1 });
    expect(refused.status()).toBe(409);
    expect(await refused.json()).toMatchObject({ status: 'stale_base', currentRevision: 2, headSegmentHash: latest.segmentHash });

    const warning = second.getByText('Rad na poslužitelju razlikuje se od teksta na ovom uređaju.', { exact: false });
    await expect(warning).toBeVisible({ timeout });
    await second.getByRole('button', { name: 'Odluči o razlici' }).click();
    const dialog = second.getByRole('dialog', { name: 'Rad na poslužitelju razlikuje se od teksta na ovom uređaju' });
    await expect(dialog.locator('del').filter({ hasText: 'Zid' })).toBeVisible({ timeout });
    await expect(dialog.locator('ins').filter({ hasText: 'Krov' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Zadrži tekst s ovog uređaja' })).toBeEnabled();
    expect(await history(second, [original, latest])).toEqual(before);
    await dialog.getByRole('button', { name: 'Uzmi verziju s poslužitelja' }).click();
    await expect(dialog).toHaveCount(0, { timeout });
    await expect(warning).toHaveCount(0);
    await expect(editorOf(second)).toContainText(prefix + server, { timeout });
    await expect(editorOf(second)).not.toContainText(local.trim());
    const resumed = await accepted(second, end, 2);
    expect(resumed.documentId).toBe(documentId);
    const saved = [original, latest, resumed];
    expect(await history(teacher, saved)).toEqual(await history(second, saved));

    for (const [page, path] of [
      [second, app('/student/radni-prostor/' + assignmentId + '/reprodukcija')],
      [teacher, app('/nastavnik/rad/' + documentId + '/reprodukcija')],
    ] as const) {
      await page.bringToFront();
      await page.goto(path);
      await page.getByRole('button', { name: 'Reproduciraj cijeli rad', exact: true }).click({ timeout });
      const player = page.locator('[data-rp-window]');
      const slider = player.getByLabel('Položaj u zapisu');
      await slider.press('End');
      await expect(player.getByRole('status').first()).toContainText('Promjena 3 od 3');
      const paper = player.locator('article').first();
      await expect(paper).toContainText(prefix + server + end);
      await expect(paper).not.toContainText(local.trim());
    }
  } finally {
    await Promise.all([teacherContext.close(), firstContext.close(), secondContext.close()]);
  }
});

import { appendFileSync } from 'node:fs';
import { join } from 'node:path';

// Isolated AR0 benchmark. Same signed revision for every fresh browser profile.
test('AR0.3 — 3 prikaza, 20 ponavljanja, prva vidljiva promjena', async ({ browser }, info) => {
  test.setTimeout(1_800_000);
  const tc = await browser.newContext({ baseURL: webOrigin });
  const sc = await browser.newContext({ baseURL: webOrigin });
  try {
    const teacher = await tc.newPage();
    const student = await sc.newPage();
    await signInThroughPreloader(teacher, 'demo-teacher');
    await expect(teacher).toHaveURL(webOrigin + demoTeacherHome);
    const id = randomUUID().slice(0,8);
    const {assignmentId,code} = await createFreshAssignment(teacher,{courseName:'Ogledni kolegij AR '+id,title:'Biljke '+id});
    await signInUnenrolledStudent(student);
    const path = await enrolFirstCourseAndStartWork(student,code,assignmentId);
    await student.getByRole('button',{name:'Preskoči vodič',exact:true}).click({timeout});
    await accepted(student,'Sjemenka.',0);
    await accepted(student,' List.',1);
    await accepted(student,' Cvijet.',2);
    const storageState = await sc.storageState();
    await student.close();
    const sizes = [[1440,900],[820,1180],[390,844]];
    const file = join(info.project.outputDir,'ar0.jsonl');
    const failures: string[] = []; const counts = [0,0,0];
    for(let i=0;i<40 && counts.some(n=>n<20);i++) for(let k=0;k<3;k++){
      const index=(i+k)%3; if(counts[index]>=20)continue; const [width,height] = sizes[index];
      const ctx = await browser.newContext({baseURL:webOrigin,viewport:{width,height},storageState,hasTouch:width<1000});
      let stage = 'otvaranje';
      try {
        const page = await ctx.newPage();
        page.setDefaultTimeout(30000);
        await page.goto(path,{waitUntil:'domcontentloaded'});
        const ed = editorOf(page);
        await expect(ed).toHaveAttribute('aria-readonly','false',{timeout:30000});
        await expect(ed).toContainText('Cvijet.',{timeout:30000});
        const coldOpenMs = await page.evaluate(()=>performance.now());
        stage = 'unos';
        await expect(ed).not.toContainText('x');
        await page.getByRole('button',{name:'Preskoči vodič',exact:true}).click({timeout:1800}).catch(()=>{});
        await ed.click();
        await page.keyboard.press('Control+End');
        // Prevent persisting the benchmark character, leave all other traffic untouched.
        await page.route('**/api/v1/evidence/commit**',route=>route.abort());
        await ed.evaluate(el=>{
          const state = window as Window & {arEdit?:Promise<number>};
          state.arEdit=new Promise(resolve=>{
            el.addEventListener('keydown',()=>{
              const start=performance.now();
              const check=()=>{
                if(el.textContent?.includes('x'))requestAnimationFrame(()=>resolve(performance.now()-start));
                else if(performance.now()-start>3000)resolve(-1);
                else requestAnimationFrame(check);
              };
              requestAnimationFrame(check);
            },{once:true,capture:true});
            setTimeout(()=>resolve(-1),5000);
          });
        });
        await page.keyboard.press('x');
        const firstEditMs = await page.evaluate(()=>(window as Window & {arEdit:Promise<number>}).arEdit);
        expect(firstEditMs).toBeGreaterThan(0);
        await page.close();
        stage = 'reprodukcija';
        const rp = await ctx.newPage();
        rp.setDefaultTimeout(30000);
        await rp.goto(path+'/reprodukcija');
        await rp.getByRole('button', { name: 'Reproduciraj cijeli rad', exact: true }).click();
        const player = rp.locator('[data-rp-window]');
        const play = player.locator('button[data-play]').first();
        const slider = player.getByLabel('Položaj u zapisu');
        await expect(play).toHaveAttribute('aria-pressed', /^(true|false)$/);
        if (await play.getAttribute('aria-pressed') === 'true') await play.click();
        await expect(play).toHaveAttribute('aria-pressed', 'false');
        await slider.press('Home');
        await expect(slider).toHaveValue('0');
        const reading = player.locator('article').first();
        await expect(reading).toBeVisible();
        await expect(reading).not.toContainText(/Sjemenka|List\.|Cvijet/);

        // Setup is complete. Every sample starts with the same Play click at
        // position zero. Check the baseline again inside that click, before
        // the application handles it, and wait for an actual advance.
        await play.evaluate(button => {
          type Transition = { ms: number; from: number; to: number; text: string };
          const state = window as Window & { arReplay?: Promise<Transition | null> };
          state.arReplay = new Promise(resolve => {
            button.addEventListener('click', () => {
              const window = button.closest('[data-rp-window]');
              const position = window?.querySelector<HTMLInputElement>('#rp-r');
              const article = window?.querySelector('article');
              if (!position || !article || position.value !== '0'
                  || button.getAttribute('aria-pressed') !== 'false'
                  || /Sjemenka|List\.|Cvijet/.test(article.textContent ?? '')) {
                resolve(null);
                return;
              }
              const start = performance.now();
              const check = () => {
                const to = Number(position.value);
                const text = window?.querySelector('article')?.textContent?.trim() ?? '';
                if (to > 0 && text.includes('Sjemenka.') && !/List\.|Cvijet/.test(text)) {
                  resolve({ ms: performance.now() - start, from: 0, to, text: 'Sjemenka.' });
                } else if (performance.now() - start >= 10_000) {
                  resolve(null);
                } else {
                  requestAnimationFrame(check);
                }
              };
              requestAnimationFrame(check);
            }, { once: true, capture: true });
            setTimeout(() => resolve(null), 12_000);
          });
        });
        await play.click();
        const transition = await rp.evaluate(() =>
          (window as Window & {
            arReplay: Promise<{ ms: number; from: number; to: number; text: string } | null>;
          }).arReplay);
        if (transition === null) throw new Error('Reprodukcija nije prešla od položaja 0 do prvog teksta.');
        expect(transition.ms).toBeGreaterThan(0);
        const row = {
          width, height, iteration: i + 1, coldOpenMs, firstEditMs, replayMs: transition.ms,
          replayFrom: transition.from, replayTo: transition.to, replayFirstText: transition.text,
          browser: browser.version(),
        };
        appendFileSync(file,JSON.stringify(row)+'\n');
        counts[index]++; console.log('AR0_RESULT '+JSON.stringify(row));
      }catch(error){
        const reason=String(error).replace(/\x1b\[[0-9;]*m/g,'').split('\n')[0].slice(0,130);
        failures.push(width+' '+stage+' '+reason);
        console.log('AR0_FAIL',width,stage,reason);
        appendFileSync(file,JSON.stringify({width,height,iteration:i+1,stage,reason})+'\n');
        if(failures.length>=4 && !counts.some(Boolean))throw error;
      }finally{await ctx.close();}
    }
    expect(counts).toEqual([20,20,20]);
  }finally{await Promise.all([tc.close(),sc.close()]);}
});
