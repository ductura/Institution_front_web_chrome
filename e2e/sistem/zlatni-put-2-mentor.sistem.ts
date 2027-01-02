import { createHash, randomUUID } from 'node:crypto';

import { expect, test, type Page } from '@playwright/test';

import { createTextAnchor } from '../../packages/editor-core/src/document/collaboration/anchor';
import { isNodeId } from '../../packages/editor-core/src/document/document/schema';
import { teacherCommentsMessages as commentText } from '../../packages/app/src/host/teacher/comments/messages.hr';
import { n09Messages } from '../../packages/app/src/host/teacher/n09/messages.hr';
import { n11Messages } from '../../packages/app/src/host/teacher/n11/messages.hr';
import { fastPathHostText } from '../../packages/app/src/host/teacher/n05/messages.hr';
import { workFrameMessages } from '../../packages/app/src/host/teacher/n06/messages.hr';
import { n10Messages } from '../../packages/app/src/host/teacher/n10/messages.hr';
import { messagesHr as t } from '../../src/lib/i18n/messages.hr';
import { app, demoTeacherHome, webOrigin } from './stog';
import { UNCONFIRMED_V2, describePageOnFailure, expectDemoSession, signInDemoStudent, signInThroughPreloader } from './student';
import { INT03_COURSE_PREFIX } from './svjez-zadatak';

describePageOnFailure();

// ZLATNI PUT 2/3 (E2E-ZLATNI-PUT): the mentor's way on the submission the student's path (1) leaves: the list of
// students (Brz put), the work, a comment and a proposal, the comparison of versions and the replay. It is INT-04
// and INT-15, kept whole, with the proposal, comparison and replay steps added; nothing was removed.

const otherCourse = 'Ogledni seminar o gradskim krovovima';
const studentName = /Lucija Đaković/;
/**
 * How the thread names the revision it belongs to (INT-15). "V1" of the scenario is the version
 * INT-03 submitted; its number is that submission's revision as the version list gives it, the
 * same V{n} the student's submit step shows.
 */
const revisionLabel = (revision: number) => commentText.revision.replace('{n}', String(revision));

/** Set by INT-04 once the teacher's comment from the form is on screen; INT-15 reopens it. */
let commentedInUi: { workPath: string; comment: string; revision: number } | null = null;

function commentsPanel(page: Page) {
  return page.getByRole('region', { name: commentText.title, exact: true });
}

/**
 * The comment's own paragraph: the panel writes "Vi, <when> <body>" in one
 * paragraph, so the body alone is no element of its own to find by exact text.
 */
function commentBody(thread: ReturnType<Page['getByRole']>, body: string) {
  return thread.getByRole('paragraph').filter({ hasText: body });
}

async function signInTeacher(page: Page, courseTeacher: boolean) {
  await signInThroughPreloader(page, courseTeacher ? 'demo-teacher' : async (oidc) => {
    await oidc.getByLabel('Domena ustanove').fill('demo.ductus.test');
    await oidc.getByLabel('Uloga').selectOption('nastavnik');
    await oidc.getByLabel('Korisničko ime (neobavezno)').fill('demo-int04-nastavnik');
    await oidc.getByRole('button', { name: 'Prijavi se', exact: true }).click();
  });
  await expect(page, courseTeacher ? 'Prijava nastavnika kolegija.' : 'Za drugog nastavnika učitaj seed-int04.sql.').toHaveURL(`${webOrigin}${demoTeacherHome}`);
  await expectDemoSession(page, 'teacher');
  const access = await page.request.get('/api/v1/teacher/access');
  await expect(access).toBeOK();
  expect(await access.json()).toMatchObject({ access: 'allowed' });
}

function postFromBrowser(page: Page, path: string, data: object) {
  return page.evaluate(async ({ path, data }) => {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(data),
    });
    return { status: response.status, body: await response.json() };
  }, { path, data });
}

test('ZLATNI PUT mentor (INT-04): popis studenata, rad, komentar i prijedlog, usporedba verzija i reprodukcija; nastavnik otvara predaju, pregledava sažetak i komentira, drugi kolegij nema pristup', async ({ page, browser }) => {
  const { assignmentId, documentId, artifactSha256, course, title } = await test.step('Pronađi spremljenu potvrdu iz INT-03', async () => {
    await signInDemoStudent(page);
    // SKP-5: INT-03 submits on a course of its own run; the newest one with a confirmed submission is
    // found from the server's state, so this test runs alone too, on any database INT-03 has run on.
    const listed = await page.request.get('/api/v1/student/assignments');
    await expect(listed).toBeOK();
    const { courses } = await listed.json() as { courses: Array<{ name: string; assignments: Array<{ id: string; title: string }> }> };
    const own = courses.filter((entry) => entry.name.startsWith(INT03_COURSE_PREFIX))
      .sort((a, b) => b.name.localeCompare(a.name));
    for (const entry of own) {
      for (const assignment of entry.assignments) {
        const response = await page.request.get(`/api/v1/student/assignments/${assignment.id}/submission`);
        await expect(response).toBeOK();
        const submission = await response.json();
        if (submission?.state !== 'potvrdeno') continue;
        expect(submission).toMatchObject({
          receipt: { payload: { assignmentId: assignment.id, documentId: expect.any(String), artifactSha256: expect.stringMatching(/^[0-9a-f]{64}$/) } },
        });
        const { payload } = submission.receipt as { payload: { assignmentId: string; documentId: string; artifactSha256: string } };
        return { ...payload, course: entry.name, title: assignment.title };
      }
    }
    throw new Error('Prvo završi INT-03 na istoj bazi: nema predanog rada na kolegiju INT-03.');
  });
  const fastPath = app(`/nastavnik/brz-put?zadatak=${encodeURIComponent(assignmentId)}`);
  const workPath = app(`/nastavnik/rad/${encodeURIComponent(documentId)}`);
  const liveApi = `/api/v1/teacher/works/${encodeURIComponent(documentId)}/live`;
  const teacher = await browser.newContext({ baseURL: webOrigin });
  const other = await browser.newContext({ baseURL: webOrigin });

  try {
    const teacherPage = await teacher.newPage();
    const { quote, nodeId } = await test.step('U Brzom putu otvori istu predaju i usporedi predani tekst', async () => {
      await signInTeacher(teacherPage, true);
      // N-01 of packages/app lists the teacher's courses without a per-assignment link to "Brz put"
      // (AssignmentFacts links /nastavnik/brz-put without ?zadatak=; open finding in INT-10), so
      // the course is checked on the home page and "Brz put" is opened by its address.
      // N-01 keeps the course groups under 'Upravljanje kolegijima'.
      await teacherPage.getByText('Upravljanje kolegijima', { exact: true }).click();
      const group = teacherPage.getByRole('main').getByRole('button').filter({ hasText: course });
      await expect(group).toHaveAttribute('aria-expanded', 'false');
      await group.click();
      await expect(teacherPage.getByRole('heading', { name: course, exact: true })).toBeVisible();
      await teacherPage.goto(fastPath);
      await expect(teacherPage).toHaveURL(fastPath);
      const submitted = teacherPage.getByRole('navigation', { name: t.fastPath.studentsLabel }).getByRole('link', { name: studentName });
      await expect(submitted.getByText(fastPathHostText.work.submitted, { exact: true })).toBeVisible();
      await submitted.click();
      const openWork = teacherPage.getByRole('link', { name: t.fastPath.openWork, exact: true });
      await expect(openWork).toHaveAttribute('href', workPath);
      const [live] = await Promise.all([
        teacherPage.waitForResponse((response) => response.url() === `${webOrigin}${liveApi}` && response.request().method() === 'GET', { timeout: 30_000 }),
        openWork.click(),
      ]);
      expect(live.status()).toBe(200);
      expect(live.headers()['ductus-live-state']).toBe('submitted');
      expect(createHash('sha256').update(await live.body()).digest('hex')).toBe(artifactSha256);
      await expect(teacherPage).toHaveURL(workPath);
      await expect(teacherPage.getByRole('status').filter({ hasText: t.liveView.submitted })).toBeVisible();
      const paragraph = teacherPage.getByRole('document', { name: t.liveView.documentLabel })
        .locator('p[data-node-id]').filter({ hasText: 'U oglednom vrtu kompostiramo lišće' });
      await expect(paragraph).toBeVisible();
      // INT-14: the teacher sees exactly V1, without the student's unconfirmed local V2.
      await expect(teacherPage.getByRole('document', { name: t.liveView.documentLabel })).not.toContainText(UNCONFIRMED_V2);
      const quote = await paragraph.innerText();
      const nodeId = await paragraph.getAttribute('data-node-id');
      if (!isNodeId(nodeId)) throw new Error('U predanom odlomku nema valjanog identifikatora za sidro komentara.');
      return { quote, nodeId };
    });

    await test.step('Pregledaj prikaz učitanog zapisa procesa', async () => {
      // Daniel 9. 12.: the record's state is on "Sažetak procesa" (N-10), linked from the live work's process strip.
      await teacherPage.getByRole('link', { name: workFrameMessages.timelineMore, exact: true }).click();
      await expect(teacherPage).toHaveURL(`${workPath}/sazetak`);
      await teacherPage.locator("summary").filter({ hasText: n10Messages.allData }).click();
      const summary = teacherPage.getByRole('region', { name: n10Messages.title });
      await expect(summary.locator('[data-record-state]')).toHaveAttribute('data-record-state', /^(complete|has_gaps)$/);
      await teacherPage.goto(workPath);
      await expect(teacherPage).toHaveURL(workPath);
    });

    const submittedRevision = await test.step('Pročitaj reviziju predane verzije iz popisa verzija', async () => {
      // INT-15: a teacher's comment names the revision it is written on; the shown text is the newest submission.
      const versions = await teacherPage.request.get(`/api/v1/works/${encodeURIComponent(documentId)}/versions`);
      await expect(versions).toBeOK();
      const { versions: listed } = await versions.json() as { versions: { kind: string; revision: number }[] };
      const submission = listed.find((version) => version.kind === 'submission');
      if (submission === undefined) throw new Error('Popis verzija nema predaju iz INT-03.');
      return submission.revision;
    });

    const comment = `Pojasnite odabir lišća za kompostiranje (${randomUUID()}).`;
    await test.step('Spremi komentar uz predani odlomak i ponovno ga pročitaj s poslužitelja', async () => {
      const anchor = createTextAnchor({ nodeId, nodeText: quote, start: 0, end: quote.length });
      const created = await postFromBrowser(teacherPage, '/api/v1/comments/create', {
        documentId, body: comment, anchor, revision: submittedRevision,
      });
      expect(created.status).toBe(200);
      expect(created.body).toMatchObject({ id: expect.any(String) });
      const listed = await postFromBrowser(teacherPage, '/api/v1/comments/list', { documentId });
      expect(listed.status).toBe(200);
      expect(listed.body.comments).toEqual(expect.arrayContaining([
        expect.objectContaining({
          threadId: created.body.id, position: 1, authorRole: 'teacher', isOwn: true, body: comment, anchor,
          revision: submittedRevision,
        }),
      ]));
    });

    await test.step('Kroz obrazac na prikazu rada komentiraj predanu V1 i vidi komentar u niti', async () => {
      const uiComment = `Navedite izvor za udio lišća u kompostu (${randomUUID()}).`;
      const paragraph = teacherPage.getByRole('document', { name: t.liveView.documentLabel })
        .locator(`p[data-node-id="${nodeId}"]`);
      // The panel opens the form for the passage marked in the text (mouseup on the document).
      await paragraph.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const selection = window.getSelection();
        if (!selection) throw new Error('Preglednik nema odabira teksta.');
        selection.removeAllRanges();
        selection.addRange(range);
        element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      });
      const panel = commentsPanel(teacherPage);
      const form = panel.getByRole('form', { name: commentText.newTitle, exact: true });
      await expect(form).toBeVisible();
      await expect(form).toContainText(quote.trim().slice(0, 30));
      const [created] = await Promise.all([
        teacherPage.waitForResponse((response) => response.url() === `${webOrigin}/api/v1/comments/create`
          && response.request().method() === 'POST'),
        (async () => {
          await form.getByRole('textbox', { name: commentText.newLabel, exact: true }).fill(uiComment);
          await form.getByRole('button', { name: commentText.newSubmit, exact: true }).click();
        })(),
      ]);
      expect(created.status()).toBe(200);
      expect(created.request().postDataJSON()).toMatchObject({
        documentId, body: uiComment, anchor: { nodeId }, revision: submittedRevision,
      });
      await expect(panel.getByRole('status').filter({ hasText: commentText.added })).toBeVisible();
      const thread = panel.getByRole('article').filter({ hasText: uiComment });
      await expect(thread).toHaveCount(1);
      await expect(commentBody(thread, uiComment)).toHaveText(new RegExp(`^${commentText.own}, `));
      await expect(commentBody(thread, uiComment)).toBeVisible();
      commentedInUi = { workPath, comment: uiComment, revision: submittedRevision };
    });

    await test.step('Predani rad odbija prijedlog izmjene i ne stvara novu nit', async () => {
      const proposal = `Kompostiramo lišće i košenu travu (${randomUUID().slice(0, 8)}).`;
      const paragraph = teacherPage.getByRole('document', { name: t.liveView.documentLabel })
        .locator(`p[data-node-id="${nodeId}"]`);
      await paragraph.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const selection = window.getSelection();
        if (!selection) throw new Error('Preglednik nema odabira teksta.');
        selection.removeAllRanges();
        selection.addRange(range);
        element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      });
      const panel = commentsPanel(teacherPage);
      const form = panel.getByRole('form', { name: commentText.newTitle, exact: true });
      await expect(form).toBeVisible();
      await form.locator('summary').filter({ hasText: commentText.extras }).click();
      await form.getByRole('textbox', { name: commentText.suggestion.label }).fill(proposal);
      // A valid proposal on a submitted revision must conflict without writing a thread.
      const before = await postFromBrowser(teacherPage, '/api/v1/comments/list', { documentId });
      expect(before.status).toBe(200);
      const [answer] = await Promise.all([
        teacherPage.waitForResponse((response) => response.url() === `${webOrigin}/api/v1/comments/create`
          && response.request().method() === 'POST' && response.request().postDataJSON()?.suggestion === proposal, { timeout: 30_000 }),
        form.getByRole('button', { name: commentText.newSubmit, exact: true }).click(),
      ]);
      expect(answer.request().postDataJSON()).toMatchObject({
        documentId, anchor: { nodeId }, revision: submittedRevision, suggestion: proposal,
      });
      expect(answer.status()).toBe(409);
      expect(await answer.json()).toMatchObject({ code: 'conflict' });
      const after = await postFromBrowser(teacherPage, '/api/v1/comments/list', { documentId });
      expect(after.status).toBe(200);
      expect(after.body.comments).toEqual(before.body.comments);
    });

    await test.step('Usporedba verzija: stranica se otvara, a uz jednu poslanu verziju kaže da usporedbe još nema', async () => {
      await teacherPage.goto(`${workPath}/usporedba`);
      await expect(teacherPage).toHaveURL(`${workPath}/usporedba`);
      await expect(teacherPage.getByRole('heading', { name: n11Messages.title, exact: true })).toBeVisible();
      await expect(teacherPage.getByText(n11Messages.empty, { exact: true })
        .or(teacherPage.getByRole('heading', { name: n11Messages.resultTitle, exact: true })).first()).toBeVisible({ timeout: 30_000 });
      await expect(teacherPage.getByText(n11Messages.versionsError, { exact: true })).toHaveCount(0);
    });

    await test.step('Reprodukcija rada: promjene predanog rada učitane s poslužitelja', async () => {
      await teacherPage.goto(`${workPath}/reprodukcija`);
      await expect(teacherPage).toHaveURL(`${workPath}/reprodukcija`);
      await expect(teacherPage.getByRole('heading', { name: n09Messages.title, exact: true })).toBeVisible();
      // The controls sit in the replay window, which stays hidden until "popOpen" opens it.
      await expect(teacherPage.getByText(n09Messages.loading, { exact: true })).toHaveCount(0, { timeout: 30_000 });
      await teacherPage.getByRole('button', { name: n09Messages.popOpen }).click();
      await expect(teacherPage.getByRole('group', { name: n09Messages.controlsLabel, exact: true })).toBeVisible({ timeout: 30_000 });
      await expect(teacherPage.getByText(n09Messages.error, { exact: true })).toHaveCount(0);
      await expect(teacherPage.getByText(n09Messages.empty, { exact: true }), 'Predani rad ima promjene za prikaz').toHaveCount(0);
    });

    await test.step('Studio na predaji prikazuje odlomak iz V1 i privatne radnje nastavnika', async () => {
      await teacherPage.goto(workPath);
      await teacherPage.getByRole('button', { name: 'Studio', exact: true }).click();
      const studio = teacherPage.frameLocator('iframe[title="Ductura Studio"]');
      const search = studio.getByRole('searchbox', { name: 'Pretraži sve alate' });
      await search.fill('60');
      await search.press('Enter');
      await studio.getByRole('button', { name: 'Zabilježi etapu', exact: true }).click();
      // The label is truncated at 56 characters. Include the start of this run's unique ID.
      const linked = studio.locator('#wt-linked');
      await expect(linked).toContainText(quote.slice(0, 50));
      await expect(linked).not.toContainText(UNCONFIRMED_V2);
      await expect(studio.locator('.wt-stage')).toContainText('Privatni zapis');
      const draftMenu = studio.locator('.wt-stage .wt-actions > summary');
      const prepare = studio.locator('.wt-stage [data-do=prepare-entry]');
      await expect(prepare).toBeHidden();
      await draftMenu.click();
      await expect(prepare).toBeVisible();
      await draftMenu.press('Escape');
      await expect(prepare).toBeHidden();
      await expect(draftMenu).toBeFocused();
      await studio.locator('.wt-stage [data-do=cancel]').click();
      await studio.locator('.su-alati').click();
      await search.fill('13');
      await search.press('Enter');
      await studio.locator('#as-blind-note').focus();
      await expect(studio.locator('#as-comment-info')).toBeVisible();
    });

    await test.step('Drugi nastavnik iz iste ustanove ne vidi predaju ni kroz popis ni izravnim otvaranjem', async () => {
      const otherPage = await other.newPage();
      await signInTeacher(otherPage, false);
      await otherPage.getByText('Upravljanje kolegijima', { exact: true }).click();
      await otherPage.getByRole('button', { name: 'Proširi sve', exact: true }).click();
      await expect(otherPage.getByRole('heading', { name: otherCourse, exact: true })).toBeVisible();
      await expect(otherPage.getByText(title, { exact: true })).toHaveCount(0);
      const [foreignList] = await Promise.all([
        otherPage.waitForResponse((response) => response.url() === `${webOrigin}/api/v1/teacher/fast-path`
          && response.request().method() === 'POST' && response.request().postDataJSON()?.assignmentId === assignmentId),
        otherPage.goto(fastPath),
      ]);
      expect(foreignList.status()).toBe(200);
      expect(await foreignList.json()).toEqual({ kind: 'ok', students: [] });
      await expect(otherPage.getByText(fastPathHostText.emptyText, { exact: true })).toBeVisible();
      await expect(otherPage.getByRole('link', { name: t.fastPath.openWork, exact: true })).toHaveCount(0);

      const [denied] = await Promise.all([
        otherPage.waitForResponse((response) => response.url() === `${webOrigin}${liveApi}` && response.request().method() === 'GET'),
        otherPage.goto(workPath),
      ]);
      expect(denied.status()).toBe(404);
      await expect(otherPage.getByText(t.liveView.connection.notFound, { exact: true })).toBeVisible();
      await expect(otherPage.getByRole('document', { name: t.liveView.documentLabel })).toHaveCount(0);
      const summary = await postFromBrowser(otherPage, '/api/v1/process-summary', { documentId });
      expect(summary.status).toBe(404);
      const comments = await postFromBrowser(otherPage, '/api/v1/comments/list', { documentId });
      expect(comments.status).toBe(403);
      expect(comments.body).toMatchObject({ code: 'forbidden' });
    });
  } finally {
    await Promise.all([teacher.close(), other.close()]);
  }
});

test('INT-15: komentar nastavnika iz obrasca prikazan je uz reviziju V1', async ({ page }) => {
  const opened = await test.step('Ponovno otvori rad i nađi komentar iz INT-04', async () => {
    const earlier = commentedInUi;
    if (earlier === null) throw new Error('Prvo mora proći korak obrasca u INT-04 u istom pokretanju.');
    const { workPath, comment, revision } = earlier;
    await signInTeacher(page, true);
    await page.goto(workPath);
    await expect(page).toHaveURL(workPath);
    // A submitted work opens its rail on "Sadržaj"; the teacher picks the comments tab, as they would.
    const commentsTab = page.getByRole('tab', { name: /^Komentari/ });
    await expect(commentsTab).toBeVisible();
    await commentsTab.click();
    const thread = commentsPanel(page).getByRole('article').filter({ hasText: comment });
    await expect(commentBody(thread, comment)).toBeVisible();
    return { thread, revision };
  });

  await test.step('Nit komentara navodi reviziju V1', async () => {
    await expect(opened.thread.getByText(revisionLabel(opened.revision), { exact: true })).toBeVisible({ timeout: 5_000 });
  });
});
