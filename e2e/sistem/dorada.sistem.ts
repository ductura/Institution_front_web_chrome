import { createHash, randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';

import { n09Messages as replayText } from '../../packages/app/src/host/teacher/n09/messages.hr';
import { app, demoStudentHome, webOrigin } from './stog';
import { describePageOnFailure, dismissGuide, expectDemoSession, signInDemoStudent, signInThroughPreloader, signInUnenrolledStudent } from './student';
import { createFreshAssignment, enrolFirstCourseAndStartWork } from './svjez-zadatak';

describePageOnFailure();

async function save(page: Page, addition: string, offline = false) {
  const editor = page.getByRole('textbox', { name: 'Tekst rada', exact: true });
  await expect(editor).toBeEditable({ timeout: 30_000 });
  await dismissGuide(page);
  await editor.click();
  await page.keyboard.press('Control+End');
  const chip = page.locator('footer[aria-label="Stanje rada"] [data-tone]').first();
  if (offline) {
    await page.context().setOffline(true);
    try {
      await page.keyboard.insertText(addition);
      await expect(editor).toContainText(addition.trim());
      await expect(chip).toContainText('Izvan mreže, spremljeno na uređaju', { timeout: 20_000 });
    } catch (error) {
      await page.context().setOffline(false);
      throw error;
    }
  }
  const [commit] = await Promise.all([
    page.waitForResponse(response => {
      if (response.url() !== webOrigin + '/api/v1/evidence/commit' || response.request().method() !== 'POST'
        || [202, 426].includes(response.status())) return false;
      const snapshot = response.request().postDataJSON()?.document;
      return typeof snapshot === 'string' && Buffer.from(snapshot, 'base64').toString('utf8').includes(addition.trim());
    }, { timeout: 30_000 }),
    offline ? page.context().setOffline(false) : page.keyboard.insertText(addition),
  ]);
  expect(commit.status()).toBe(200);
  const { documentId, document } = commit.request().postDataJSON();
  const { revision } = await commit.json();
  expect(revision).toBeGreaterThan(0);
  await expect(chip).toHaveText('Spremljeno na poslužitelju', { timeout: 30_000 });
  return { documentId: documentId as string, revision: revision as number,
    artifactSha256: createHash('sha256').update(Buffer.from(document, 'base64')).digest('hex') };
}

async function replay(page: Page, documentId: string) {
  const answer = await page.evaluate(async (documentId) => {
    const response = await fetch('/api/v1/evidence/replay', {
      method: 'POST', headers: { 'content-type': 'application/json', 'ductus-protocol': '1' },
      body: JSON.stringify({ documentId, from: 0 }),
    });
    return { status: response.status, body: await response.json() };
  }, documentId);
  expect(answer.status).toBe(200);
  expect(answer.body).toMatchObject({ replayFormat: 'ductus-evidence-replay-v1', next: null });
  return answer.body;
}

// The published form makes the declaration mandatory (SRV #1795). The first submission fills it in; after
// the return the text has changed, so the kept declaration is stale and only its confirmation is repeated.
async function declare(page: Page, dialog: Locator, declaration: 'new' | 'stale') {
  const send = dialog.getByRole('button', { name: 'Potvrdi predaju', exact: true });
  const confirmed = dialog.getByRole('checkbox', { name: 'Potvrđujem izjavu', exact: true });
  const again = dialog.getByRole('checkbox', { name: 'Potvrđujem izjavu ponovno', exact: true });
  // Said twice on purpose: next to the declaration and as the reason why the work cannot be submitted yet.
  const staleText = 'Tekst rada se promijenio nakon potvrde. Izjavu treba potvrditi ponovno.';
  const stale = dialog.getByText(staleText, { exact: true });
  const box = declaration === 'new' ? confirmed : again;
  await expect(dialog.getByRole('region', { name: 'Izjava o ljudskoj pomoći' })).toBeVisible();
  if (declaration === 'new') {
    await expect(box).toBeDisabled();
    await expect(stale).toHaveCount(0);
  } else {
    await expect(stale).toHaveCount(2);
    await expect(dialog.getByRole('status').filter({ hasText: staleText })).toBeVisible();
    await expect(dialog.locator('#submission-why')).toBeVisible();
    await expect(dialog.locator('#submission-why')).toHaveText(staleText);
    await expect(box).toBeEnabled();
  }
  await expect(box).not.toBeChecked();
  // Without a confirmed declaration the work cannot go on to the submission.
  await expect(send).toHaveAttribute('aria-disabled', 'true');
  await send.click({ force: true });
  await expect(page.getByRole('dialog', { name: 'Predati rad?' })).toHaveCount(0);
  await expect(dialog).toBeVisible();
  if (declaration === 'new') {
    await dialog.getByRole('button', { name: 'Spremi izjavu' }).click();
    await expect(dialog.getByText('Izjava o pomoći je spremljena na poslužitelju.')).toBeVisible();
    await expect(box).toBeEnabled();
    await expect(send).toHaveAttribute('aria-disabled', 'true');
  }
  await box.click();
  await expect(confirmed).toBeChecked();
  await expect(stale).toHaveCount(0);
  await expect(send).not.toHaveAttribute('aria-disabled', 'true');
}

async function submit(page: Page, assignmentId: string, saved: Awaited<ReturnType<typeof save>>, declaration: 'new' | 'stale') {
  await page.getByRole('banner', { name: 'Zadatak i prikaz' }).getByRole('link', { name: /^Predaj rad/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Predaj rad', exact: true });
  await declare(page, dialog, declaration);
  await dialog.getByRole('button', { name: 'Potvrdi predaju' }).click();
  const confirmation = page.getByRole('dialog', { name: 'Predati rad?' });
  await expect(confirmation).toBeVisible();
  expect(await confirmation.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  const [submitted] = await Promise.all([
    page.waitForResponse(r => r.url() === webOrigin + '/api/v1/submission/v4' && r.request().method() === 'POST'),
    confirmation.getByRole('button', { name: 'Predaj rad', exact: true }).click(),
  ]);
  expect(submitted.status()).toBe(200);
  const body = await submitted.json();
  expect(body).toMatchObject({ status: 'submitted', receipt: { payload: { ...saved, assignmentId, submissionId: expect.any(String) } } });
  await expect(page.getByRole('heading', { name: /^Predano / })).toBeVisible({ timeout: 30_000 });
  return body.receipt.payload.submissionId as string;
}

/** A returned work first shows what the teacher asked for; the student goes on to the editor from there. */
async function continueWriting(page: Page) {
  await page.locator('#mast').getByRole('button', { name: 'Nastavi pisati' }).click({ timeout: 30_000 });
  await page.getByRole('dialog').getByRole('button', { name: 'Otvori editor' }).click();
}

// The return of a whole submission and a decision on its plan item are separate server operations.
test('Dorada: dvije predaje s obveznom izjavom, odgovor s mobitela i zasebno prihvaćanje stavke i rada', async ({ browser, page: student }) => {
  test.setTimeout(540_000);
  const otherContext = await browser.newContext({ baseURL: webOrigin });
  const teacherContext = await browser.newContext({ baseURL: webOrigin });
  const flow: string[][] = [['ID', 'prijelaz', 'uloga', 'očekivano', 'opaženo', 'rezultat']];
  try {
    const teacher = await teacherContext.newPage();
    await signInThroughPreloader(teacher, 'demo-teacher');
    await expectDemoSession(teacher, 'teacher');
    const suffix = randomUUID().slice(0, 8);
    const { assignmentId, code } = await createFreshAssignment(teacher, {
      courseName: 'Ogledni seminar o vrtovima ' + suffix, title: 'Ogledni kišni vrt ' + suffix,
    });
    const account = await signInUnenrolledStudent(student);
    const path = await enrolFirstCourseAndStartWork(student, code, assignmentId);
    const submission = '/api/v1/student/assignments/' + assignmentId + '/submission';
    const initialReceipt = await student.request.get(submission);
    expect(initialReceipt.status()).toBe(200);
    expect(await initialReceipt.json()).toEqual({ state: 'none' });
    // R-43: a whole middle insertion, long enough to omit without recreating a previous submission.
    const opening = 'Kišni vrt kratko zadržava vodu.';
    const offline = ' Tlo polako upija vlagu.';
    const original = opening + offline;
    const other = await otherContext.newPage();
    await signInThroughPreloader(other, 'demo-student');
    await expectDemoSession(other, 'student');
    const review = await teacherContext.newPage();
    const observe = async (stage: 'R1' | 'P1' | 'povrat' | 'R2' | 'P2', saved: Awaited<ReturnType<typeof save>>) => {
      const id = encodeURIComponent(saved.documentId);
      const headers = { 'ductus-protocol': '1' };
      const draft = stage === 'R1' || stage === 'R2';
      const target = stage === 'P2' ? saved : first;
      const attempt = stage === 'P2' ? 2 : 1;
      const check = async (role: string, expected: string, action: () => Promise<string>) => {
        try {
          const actual = await action();
          flow.push(['AR0.2', stage, role, expected, actual, 'prolaz']);
        } catch (error) {
          flow.push(['AR0.2', stage, role, expected, String(error).split('\n', 1)[0] ?? 'Nepoznata pogreška', 'blokada']);
          throw error;
        }
      };
      await Promise.allSettled([
        check('S1', draft ? 'Uređivanje privatnog teksta' : 'Potvrda predaje ili zahtjev za doradu', async () => {
          if (draft) {
            const editor = student.getByRole('textbox', { name: 'Tekst rada', exact: true });
            await expect(editor).toBeEditable();
            await expect(editor).toHaveText(stage === 'R1' ? original : original + addition);
            await expect(student.getByRole('link', { name: /^Predaj rad/ }).first()).toBeVisible();
            return 'Tekst i mogućnost predaje potvrđeni, V' + saved.revision;
          }
          if (stage === 'povrat') await expect(student.getByRole('button', { name: 'Nastavi pisati' }).first()).toBeVisible();
          else await expect(student.getByRole('heading', { name: /^Predano / })).toBeVisible();
          const receipt = await student.request.get(submission);
          expect(receipt.status()).toBe(200);
          if (stage === 'povrat') {
            expect(await receipt.json()).toEqual({ state: 'none' });
            const history = await student.request.get(submission + '/history');
            expect(history.status()).toBe(200);
            expect((await history.json()).events).toContainEqual(expect.objectContaining({
              kind: 'submission', attempt: 1, revision: first.revision, submissionId: firstId,
            }));
            return 'Vidljiv zahtjev za doradu, P1 sačuvana u povijesti';
          }
          expect((await receipt.json()).receipt.payload).toMatchObject({ ...saved, submissionId: expect.any(String) });
          return 'Potvrda i otisak V' + saved.revision;
        }),
        check('M1', stage === 'R1' ? 'Nema nacrta' : 'Samo P' + attempt, async () => {
          const url = '/api/v1/teacher/works/' + id + '/live';
          const live = await review.request.get(url, { headers });
          const legacy = await review.request.get('/api/v1/live/' + id, { headers });
          await review.goto(app('/nastavnik/rad/' + id));
          if (stage === 'R1') {
            expect([live.status(), legacy.status()]).toEqual([204, 204]);
            await expect(review.getByText('Student još nije poslao tekst.', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
            await expect(review.locator('body')).not.toContainText(opening);
            await expect(review.getByRole('form', { name: 'Novi komentar' })).toHaveCount(0);
            return '204 na oba puta, nema teksta ni obrasca';
          }
          const publication = { 'ductus-live-state': 'submitted', 'ductus-live-revision': String(target.revision), 'ductus-live-attempt': String(attempt) };
          for (const response of [live, legacy]) {
            expect(response.status()).toBe(200);
            expect(createHash('sha256').update(await response.body()).digest('hex')).toBe(target.artifactSha256);
          }
          expect(live.headers()).toMatchObject(publication);
          const again = await review.request.get(url, { headers: { ...headers, 'if-none-match': live.headers().etag! } });
          expect(again.status()).toBe(304);
          expect(again.headers()).toMatchObject(publication);
          await expect(review.locator('p[data-node-id]').filter({ hasText: original }).first()).toHaveText(stage === 'P2' ? original + addition : original, { timeout: 30_000 });
          const submitted = await review.request.get('/api/v1/teacher/works/' + id + '/submitted-versions/' + target.revision, { headers });
          if (stage === 'povrat' || stage === 'R2') {
            expect(submitted.status()).toBe(404);
            expect(await submitted.json()).toMatchObject({ reason: 'revision_not_submitted' });
          } else {
            expect(submitted.status()).toBe(200);
            expect(createHash('sha256').update((await submitted.json()).document).digest('hex')).toBe(target.artifactSha256);
          }
          // The author can still verify P1 after P2 replaces it as the course teacher's current submission.
          const version = await student.request.get('/api/v1/works/' + id + '/versions/' + first.revision, { headers });
          expect(version.status()).toBe(200);
          expect(createHash('sha256').update((await version.json()).document).digest('hex')).toBe(first.artifactSha256);
          return '200/304, tekst i otisak P' + attempt + ', P1 nepromijenjen';
        }),
        check('S2', 'Nema rada ni na popisu ni preko poveznice', async () => {
          await other.goto(demoStudentHome);
          await expect(other).toHaveTitle('Moji zadaci, Ductura');
          await expect(other.locator('body')).not.toContainText('Ogledni kišni vrt ' + suffix);
          await expect(other.locator('a[href*="' + assignmentId + '"]')).toHaveCount(0);
          const list = await other.request.get('/api/v1/student/assignments', { headers });
          expect(list.status()).toBe(200);
          expect(await list.text()).not.toContain(assignmentId);
          const denied = await other.evaluate(async doc => {
            const response = await fetch('/api/v1/evidence/replay', { method: 'POST', headers: { 'content-type': 'application/json', 'ductus-protocol': '1' }, body: JSON.stringify({ documentId: doc, from: 0 }) });
            return { http: response.status, text: await response.text() };
          }, saved.documentId);
          expect([403, 404]).toContain(denied.http);
          expect(denied.text).not.toContain(opening);
          await other.goto(path);
          await expect(other.locator('body')).toContainText(/Stranica ne postoji|nije dostupan ovom računu|nemate pristup|nije dostupan za ovaj račun/i, { timeout: 30_000 });
          await expect(other.locator('body')).not.toContainText(opening);
          await expect(other.getByRole('textbox', { name: 'Tekst rada', exact: true })).toHaveCount(0);
          return 'Nije na popisu, reprodukcija HTTP ' + denied.http + ', izravni pristup odbijen';
        }),
      ]).then(results => {
        for (const result of results) if (result.status === 'rejected') throw result.reason;
      });
    };
    const initial = await save(student, opening);
    const first = await save(student, offline, true);
    expect(first.documentId).toBe(initial.documentId);
    expect(first.revision).toBeGreaterThan(initial.revision);
    await student.reload();
    await expect(student.getByRole('textbox', { name: 'Tekst rada', exact: true })).toHaveText(original, { timeout: 30_000 });
    await observe('R1', first);
    const firstId = await submit(student, assignmentId, first, 'new');
    await observe('P1', first);
    const work = '/api/v1/works/' + encodeURIComponent(first.documentId);
    const plans = work + '/revision-plans';
    const comment = 'Odakle dolazi voda u vrt?';
    const teacherPath = app('/nastavnik/rad/' + encodeURIComponent(first.documentId));
    await teacher.goto(teacherPath);
    const paragraph = teacher.locator('p[data-node-id]').filter({ hasText: original }).first();
    await expect(paragraph).toBeVisible();
    await paragraph.evaluate(element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    const form = teacher.getByRole('form', { name: 'Novi komentar', exact: true });
    await form.getByRole('textbox', { name: 'Novi komentar', exact: true }).fill(comment);
    const [created] = await Promise.all([
      teacher.waitForResponse(r => r.url() === webOrigin + '/api/v1/comments/create' && r.request().method() === 'POST'),
      form.getByRole('button', { name: 'Dodaj komentar', exact: true }).click(),
    ]);
    expect(created.status()).toBe(200);
    expect(created.request().postDataJSON()).toMatchObject({ documentId: first.documentId, revision: first.revision });
    const { id: threadId } = await created.json();
    expect(threadId).toEqual(expect.any(String));
    const openPlan = teacher.getByRole('button', { name: /^Plan.*1/ }).first();
    await openPlan.click();
    const dialog = teacher.getByRole('dialog', { name: 'Plan dorade' });
    await expect(dialog.getByLabel('Uputa 1')).toHaveValue(comment);
    await dialog.getByLabel('Rok za doradu').fill(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    await dialog.getByRole('button', { name: 'Pregled za studenta' }).click();
    const preview = teacher.getByRole('dialog', { name: 'Pregled za studenta' });
    await preview.getByText('Provjeri plan prije objave').click();
    const [published] = await Promise.all([
      teacher.waitForResponse(r => r.url() === webOrigin + plans && r.request().method() === 'POST'),
      preview.getByText('Objavi plan studentu').click(),
    ]);
    expect(published.status()).toBe(201);
    const plan = await published.json();
    expect(plan).toMatchObject({ revision: first.revision, items: [{ text: comment, steps: [] }] });
    const steps = plans + '/' + plan.id + '/items/' + plan.items[0].id + '/steps';
    await expect(preview.getByText('Ove su stavke već objavljene.')).toBeVisible();
    await preview.getByRole('button', { name: 'Pripremi zahtjev' }).click();
    const [returned] = await Promise.all([
      teacher.waitForResponse(r => r.url() === webOrigin + work + '/return-for-revision' && r.request().method() === 'POST'),
      teacher.getByRole('dialog', { name: 'Zatražiti doradu?' }).getByRole('button', { name: 'Pošalji zahtjev' }).click(),
    ]);
    expect(returned.status()).toBe(200);
    expect(returned.request().postDataJSON()).toMatchObject({ expectedSubmissionId: firstId });
    expect(await returned.json()).toMatchObject({ state: 'returned_for_revision', comment: expect.stringContaining(comment) });

    await student.goto(path);
    await expect(student.getByRole('complementary', { name: 'Pregled predanog rada' }).getByRole('heading', { name: 'Zatražena je dorada' })).toBeVisible({ timeout: 30_000 });
    await observe('povrat', first);
    await continueWriting(student);
    await expect(student.getByRole('textbox', { name: 'Tekst rada', exact: true })).toContainText(original, { timeout: 30_000 });
    const addition = ' Voda dotječe s krova.';
    const second = await save(student, addition);
    expect(second.documentId).toBe(first.documentId);
    expect(second.revision).toBeGreaterThan(first.revision);
    expect(second.artifactSha256).not.toBe(first.artifactSha256);

    await student.setViewportSize({ width: 360, height: 740 });
    await student.locator('[data-student-dock=""] [data-dock="mentor"]').click();
    const sheet = student.locator('dialog[data-drawer-side="right"]');
    await sheet.locator('[data-row=plan]').click();
    // The plan row opens a short window first; the shared plan itself opens from its button (sample-work flow).
    await student.getByRole('dialog', { name: 'Plan dorade' }).getByRole('button', { name: /Otvori zajednički plan/ }).click();
    const shared = sheet.getByRole('region', { name: 'Zajednički plan' });
    await shared.getByText('Zajednički plan dorade').click();
    await shared.locator('summary').filter({ hasText: comment }).click();
    const text = 'Dodao sam primjer s krovom.';
    await shared.getByRole('textbox').fill(text);
    await student.setViewportSize({ width: 568, height: 320 });
    await expect(shared.getByRole('textbox')).toHaveValue(text);
    await student.setViewportSize({ width: 360, height: 740 });
    await expect(shared.getByRole('textbox')).toHaveValue(text);
    const [response] = await Promise.all([
      student.waitForResponse(r => r.url() === webOrigin + steps && r.request().method() === 'POST'),
      shared.getByText('Pošalji izmjenu na pregled').click(),
    ]);
    expect(response.status()).toBe(201);
    await expect(shared.getByRole('button', { name: /^1\s*Čeka pregled$/ })).toBeEnabled();
    await expect(shared).toContainText('0 od 1 riješeno');
    await student.keyboard.press('Escape');
    await student.setViewportSize({ width: 390, height: 844 });
    await student.goto(path);
    await continueWriting(student);
    await expect(student.getByRole('textbox', { name: 'Tekst rada', exact: true })).toHaveText(original + addition, { timeout: 30_000 });
    await observe('R2', second);
    const secondId = await submit(student, assignmentId, second, 'stale');
    await observe('P2', second);
    await Promise.all([review.close(), other.close()]);
    expect(secondId).not.toBe(firstId);

    await teacher.goto(teacherPath);
    await openPlan.click();
    await dialog.getByText('Zajednički plan dorade').click();
    await dialog.getByRole('button', { name: 'Pregledaj odgovore (1)' }).click();
    const item = dialog.getByRole('region', { name: 'Zajednički plan' }).locator('details[open]:visible');
    await expect(item.locator('p').filter({ hasText: 'Odgovor studenta' })).toContainText(text);
    // The pinned server predates persisted sources. Choose the exact thread in the UI for such plans.
    if (!plan.items[0].threadId) {
      await item.getByLabel('Komentari uz isti odlomak').selectOption(threadId);
      await expect(item.getByRole('button', { name: /Odabrani komentar/ })).toBeVisible();
    } else {
      expect(plan.items[0].threadId).toBe(threadId);
      await expect(item.getByRole('button', { name: /Izvorni komentar/ })).toBeVisible();
    }
    const change = item.locator('[data-comment-change]');
    await expect(change).toContainText('Voda dotječe s krova.');
    await expect(change.locator('ins').first()).toBeVisible();
    const [accepted] = await Promise.all([
      teacher.waitForResponse(r => r.url() === webOrigin + steps && r.request().method() === 'POST'),
      dialog.getByRole('button', { name: 'Prihvati stavku' }).click(),
    ]);
    expect(accepted.status()).toBe(201);
    expect(await accepted.json()).toMatchObject({ seq: 2, state: 'accepted' });
    await expect(dialog.getByText('Stavka 1 je prihvaćena.')).toBeVisible();
    const readPlan = async (page: Page) => {
      const result = await page.request.get(plans);
      await expect(result).toBeOK();
      return result.json();
    };
    const [mine, theirs] = await Promise.all([readPlan(student), readPlan(teacher)]);
    expect(mine).toEqual(theirs);
    expect(mine.plans).toMatchObject([{ revision: first.revision, items: [{ text: comment, steps: [
      { seq: 1, kind: 'response', state: 'revised', text }, { seq: 2, kind: 'decision', state: 'accepted' },
    ] }] }]);
    const [current, history] = await Promise.all([student.request.get(submission), student.request.get(submission + '/history')]);
    await expect(current).toBeOK();
    await expect(history).toBeOK();
    expect((await current.json()).receipt.payload).toMatchObject({ ...second, submissionId: secondId });
    const { events } = await history.json();
    const expectedEvents = [
      { kind: 'submission', attempt: 1, revision: first.revision, submissionId: firstId },
      { kind: 'submission', attempt: 2, revision: second.revision, submissionId: secondId },
    ];
    const matchHistory = (actual: unknown[]) => {
      expect(actual).toHaveLength(expectedEvents.length);
      expect(actual).toEqual(expect.arrayContaining(expectedEvents.map(event => expect.objectContaining(event))));
    };
    matchHistory(events);

    // A completed plan leaves the latest submission undecided for both readers.
    const receipt = app('/student/radni-prostor/' + assignmentId + '/predaja/potvrda');
    const submissions = app('/nastavnik/zadatak/' + assignmentId + '/predaje');
    const decision = (page: Page) => page.getByRole('region', { name: 'Odluka o radu' });
    const openHistory = async (page = teacher) => {
      await page.goto(submissions);
      await page.getByLabel(/^Više radnji:/).click();
      await page.getByRole('button', { name: /^Povijest predaja:/ }).click();
    };
    await student.setViewportSize({ width: 390, height: 844 });
    await Promise.all([student.goto(receipt), openHistory()]);
    for (const page of [teacher, student]) {
      const area = decision(page);
      await expect(area).toContainText('Predaja 2, V' + second.revision);
      await expect(area.getByRole('status')).toHaveText('Rad čeka odluku nastavnika.');
      await page.getByText('Usporedi predaje', { exact: true }).click();
      await page.getByRole('button', { name: 'Usporedi tekst' }).click();
      await expect(page.locator('details').filter({ hasText: 'Usporedi predaje' }))
        .toContainText('Voda dotječe s krova.');
    }
    const start = decision(teacher).getByRole('button', { name: 'Prihvati cijeli rad' });
    await expect(decision(student).getByRole('button', { name: 'Prihvati cijeli rad' })).toHaveCount(0);
    const endpoint = webOrigin + work + '/submission-acceptance';
    const writes: string[] = [];
    teacher.on('request', req => {
      if (req.url() === endpoint && req.method() === 'PUT') writes.push(req.postDataJSON().submissionId);
    });
    await start.click();
    await decision(teacher).getByRole('button', { name: 'Odustani' }).click();
    await expect(start).toBeVisible();
    expect(writes).toEqual([]);
    await teacher.setViewportSize({ width: 390, height: 844 });
    await expect(decision(teacher)).toContainText('Predaja 2, V' + second.revision);
    await start.click();
    const [saved] = await Promise.all([
      teacher.waitForResponse(r => r.url() === endpoint && r.request().method() === 'PUT'),
      decision(teacher).getByRole('button', { name: 'Potvrdi prihvaćanje predaje 2' }).click(),
    ]);
    expect(saved.status()).toBe(200);
    const result = await saved.json();
    expect(result).toMatchObject({ submissionId: secondId, revision: second.revision, acceptedAt: expect.any(String) });
    await decision(student).getByRole('button', { name: 'Provjeri odluku' }).click();
    const check = async (page: Page) => {
      const area = decision(page);
      await expect(area.getByRole('status')).toContainText('Rad prihvaćen');
      await expect(area.locator('time')).toHaveAttribute('datetime', result.acceptedAt);
      expect(await area.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    };
    await Promise.all([check(teacher), check(student)]);
    await teacher.setViewportSize({ width: 1440, height: 900 });
    await student.setViewportSize({ width: 1440, height: 900 });
    await Promise.all([student.reload(), openHistory()]);
    await Promise.all([check(teacher), check(student)]);
    await expect(start).toHaveCount(0);
    expect(writes).toEqual([secondId]);

    await test.step('Obje uloge vide istu reprodukciju do prihvaćene predaje', async () => {
      const [own, reviewed] = await Promise.all([replay(student, second.documentId), replay(teacher, second.documentId)]);
      expect(reviewed).toEqual(own);
      const hashes = own.segments.map((segment: string) => {
        const event = JSON.parse(segment);
        expect(event.documentId).toBe(second.documentId);
        return event.finalDocumentHash;
      });
      expect(hashes).toEqual([initial.artifactSha256, first.artifactSha256, second.artifactSha256]);
      expect(own.head.segmentHash).toBe(createHash('sha256').update(own.segments.at(-1)).digest('hex'));
      // R-104: compare both rendered documents with the accepted text, independently of the replay API.
      const checkLastPage = async (page: Page, workPath: string) => {
        await page.goto(workPath + '/reprodukcija');
        await expect(page.getByRole('button', { name: 'Reproduciraj cijeli rad', exact: true })).toBeVisible({ timeout: 30_000 });
        const summary = page.getByText('Priča rada', { exact: true });
        await expect(summary).toHaveCount(1);
        await expect(summary).toBeHidden();
        await page.setViewportSize({ width: 360, height: 800 });
        const panel = page.locator('details').filter({ has: summary });
        await expect(panel).toHaveJSProperty('open', false);
        await expect(summary).toBeVisible();
        await summary.focus();
        await page.keyboard.press('Enter');
        await expect(panel).toHaveJSProperty('open', true);
        await expect(panel.getByRole('button', { name: /Prva zabilježena promjena/ })).toBeVisible();
        await expect(panel.locator('[data-moment="first"]')).toBeVisible();
        await panel.getByRole('button', { name: 'Prikaži izjavu' }).click();
        await expect(panel.getByRole('status')).toHaveText('U izjavi je navedeno da umjetna inteligencija nije korištena. Broj prijenosa iz pomoćnika zabilježenih uz ovu izjavu je 0.');
        expect(await panel.evaluate(el => el instanceof HTMLElement && el.scrollWidth <= el.clientWidth + 1 && el.offsetHeight <= innerHeight)).toBe(true);
        await summary.click();
        await expect(panel).toHaveJSProperty('open', false);
        await expect(panel.getByRole('status')).toHaveCount(0);
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.getByRole('button', { name: replayText.popOpen, exact: true }).click();
        const player = page.getByRole('dialog', { name: replayText.popTitle, exact: true });
        await expect(player.getByRole('group', { name: replayText.controlsLabel, exact: true })).toBeVisible({ timeout: 30_000 });
        await player.getByRole('button', { name: replayText.last, exact: true }).click();
        const acceptedText = player.getByRole('document').locator('[data-node-id]');
        await expect(acceptedText).toHaveText([original + addition]);

        // R-43: remove only the middle insertion from the view. Both surrounding edits survive.
        await player.locator('[data-open-paragraph]').press('Enter');
        const paragraph = player.locator('#rp-paragraph');
        await paragraph.getByRole('button', { name: 'Rad bez jednog umetka', exact: true }).press('Enter');
        const choice = paragraph.getByRole('button', { name: /^Promjena \d+: / }).filter({ hasText: offline.trim() });
        const changeNumber = (await choice.textContent())?.match(/^Promjena (\d+):/)?.[1];
        expect(changeNumber).toBeDefined();
        await choice.press('Enter');
        const imagined = player.locator('[data-imagined]');
        await expect(imagined).toContainText('Zamišljeni prikaz bez umetka iz promjene ' + changeNumber + '.');
        await expect(acceptedText).toHaveText([opening + addition]);
        await page.keyboard.press('Escape');
        await expect(player.locator('dialog')).toHaveCount(0);
        await expect(acceptedText).toHaveText([original + addition]);
        expect(await replay(page, second.documentId)).toEqual(own);
        await expect(page.getByText(replayText.error, { exact: true })).toHaveCount(0);
        await expect(page.getByText(replayText.empty, { exact: true })).toHaveCount(0);
      };
      await Promise.all([checkLastPage(student, path), checkLastPage(teacher, teacherPath)]);
    });

    await test.step('Nakon ponovne prijave obje uloge provjeravaju predaje, ovlasti i radnje', async () => {
      const author = await browser.newPage({ baseURL: webOrigin });
      const reviewer = await browser.newPage({ baseURL: webOrigin });
      try {
        await Promise.all([signInDemoStudent(author, account), signInThroughPreloader(reviewer, 'demo-teacher')]);
        await expectDemoSession(reviewer, 'teacher');
        const headers = { 'ductus-protocol': '1' };
        const teacherVersions = '/api/v1/teacher/works/' + encodeURIComponent(first.documentId) + '/submission-versions/';
        for (const [saved, attempt] of [[first, 1], [second, 2]] as const) {
          const teacherVersion = teacherVersions + saved.revision;
          const [own, reviewed, denied] = await Promise.all([
            author.request.get(work + '/versions/' + saved.revision, { headers }),
            reviewer.request.get(teacherVersion, { headers }),
            author.request.get(teacherVersion, { headers }),
          ]);
          expect([own.status(), reviewed.status(), denied.status()]).toEqual([200, 200, 404]);
          const ownVersion = await own.json();
          const reviewedVersion = await reviewed.json();
          expect(ownVersion.revision).toBe(saved.revision);
          expect(reviewedVersion).toMatchObject({ revision: saved.revision, round: attempt, current: attempt === 2 });
          expect(createHash('sha256').update(ownVersion.document).digest('hex')).toBe(saved.artifactSha256);
          expect(reviewedVersion.document).toBe(ownVersion.document);
        }
        const [latest, authorHistory] = await Promise.all([
          author.request.get(submission, { headers }), author.request.get(submission + '/history', { headers }),
        ]);
        expect([latest.status(), authorHistory.status()]).toEqual([200, 200]);
        expect((await latest.json()).receipt.payload).toMatchObject({ ...second, submissionId: secondId });
        matchHistory((await authorHistory.json()).events);
        await reviewer.goto(teacherPath);
        await expect(reviewer.locator('p[data-node-id]').filter({ hasText: original }).first()).toHaveText(original + addition, { timeout: 30_000 });
        await Promise.all([author.goto(receipt), openHistory(reviewer)]);
        const compareAfterSignIn = async (page: Page) => {
          await check(page);
          await expect(decision(page).getByRole('button', { name: 'Prihvati cijeli rad' })).toHaveCount(0);
          const comparison = page.locator('details').filter({ has: page.getByText('Usporedi predaje', { exact: true }) });
          await comparison.getByText('Usporedi predaje', { exact: true }).click();
          await expect(comparison.getByLabel('Ranija predaja')).toHaveValue(firstId);
          await expect(comparison.getByLabel('Kasnija predaja')).toHaveValue(secondId);
          await comparison.getByRole('button', { name: 'Usporedi tekst' }).click();
          await expect(comparison.getByText('Prije', { exact: true }).locator('..')).toHaveText('Prije' + original);
          await expect(comparison.getByText('Poslije', { exact: true }).locator('..')).toHaveText('Poslije' + original + addition);
        };
        await Promise.all([compareAfterSignIn(author), compareAfterSignIn(reviewer)]);
      } finally {
        await Promise.all([author.close(), reviewer.close()]);
      }
    });
  } finally {
    await test.info().attach('tok.csv', {
      contentType: 'text/csv',
      body: flow.map(row => row.map(field => '"' + field.replaceAll('"', '""') + '"').join(',')).join('\n') + '\n',
    });
    await otherContext.close();
    await teacherContext.close();
  }
});
