import { submitForReplay } from './priprema-predaje';
import { createHash, randomUUID } from 'node:crypto';

import { expect, test, type APIResponse, type Page, type Request as NetworkRequest, type Response, type Route } from '@playwright/test';

import { commentsHr } from '../../packages/app/src/host/editor/comments/messages.hr';
import { n09Messages as replayText, trackMessages } from '../../packages/app/src/host/teacher/n09/messages.hr';
import { railMessages } from '../../packages/app/src/host/teacher/n09/rail.messages.hr';
import { createTextAnchor } from '../../packages/editor-core/src/document/collaboration/anchor';
import { isNodeId } from '../../packages/editor-core/src/document/document/schema';
import { editorSuggestionsHr } from '../../src/components/editor/suggestions/messages.hr';
import { app, demoTeacherHome, webOrigin } from './stog';
import { describePageOnFailure, dismissGuide, openStudentPanel, expectDemoSession, signInThroughPreloader, signInUnenrolledStudent } from './student';
import { createFreshAssignment, enrolFirstCourseAndStartWork, postFromPage } from './svjez-zadatak';

describePageOnFailure();

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const isPost = (response: Response, path: string) => response.url() === `${webOrigin}${path}` && response.request().method() === 'POST';
const editorOf = (page: Page) => page.getByRole('textbox', { name: 'Tekst rada', exact: true });
const saved = (page: Page) => expect(page.locator('footer[aria-label="Stanje rada"]').locator('[data-tone]').first())
  .toHaveText('Spremljeno na poslužitelju', { timeout: 30_000 });

function waitForCommit(page: Page, text: string, documentId?: string) {
  return page.waitForResponse((response) => {
    if ((!isPost(response, '/api/v1/evidence/commit') && !isPost(response, '/api/v1/evidence/commit/v4'))
      || [202, 426].includes(response.status())) return false;
    const body = response.request().postDataJSON();
    return (documentId === undefined || body.documentId === documentId) && typeof body.document === 'string'
      && Buffer.from(body.document, 'base64').toString('utf8').includes(text);
  }, { timeout: 30_000 });
}

async function observeAcceptanceConsumption(page: Page, suggestionId: string) {
  let consumed = false;
  await page.exposeFunction('__replayAcceptanceConsumed', () => { consumed = true; });
  await page.evaluate((suggestionId) => {
    const observed = window as typeof window & {
      __replayAcceptanceConsumed(): Promise<void>;
      __restoreReplayFetch?: () => void;
    };
    const original = window.fetch;
    window.fetch = async (input, init) => {
      const response = await original(input, init);
      const url = input instanceof Request ? input.url : String(input);
      if (new URL(url, location.href).pathname !== '/api/v1/suggestions/accept'
        || init?.method !== 'POST' || typeof init.body !== 'string'
        || JSON.parse(init.body).suggestionId !== suggestionId) return response;
      let notified = false;
      const afterBody = () => {
        if (notified) return;
        notified = true;
        // Observe the client's real body read, preserving the response and its exact bytes. The
        // next task runs after createApi/acceptProposal and the late continuation's promise
        // reactions. Merely awaiting route.fulfill() could release B before A tries to resume.
        setTimeout(() => { void observed.__replayAcceptanceConsumed(); }, 0);
      };
      const arrayBuffer = response.arrayBuffer.bind(response);
      response.arrayBuffer = async () => { const bytes = await arrayBuffer(); afterBody(); return bytes; };
      const json = response.json.bind(response);
      response.json = async () => { const body = await json(); afterBody(); return body; };
      return response;
    };
    observed.__restoreReplayFetch = () => { window.fetch = original; delete observed.__restoreReplayFetch; };
  }, suggestionId);
  return {
    consumed: () => consumed,
    restore: () => page.evaluate(() => (window as typeof window & { __restoreReplayFetch?: () => void }).__restoreReplayFetch?.()),
  };
}

async function committed(response: Response) {
  expect(response.status(), await response.text()).toBe(200);
  const request = response.request().postDataJSON();
  const result = await response.json();
  expect(request.segments).toHaveLength(1);
  const segmentBytes = Buffer.from(request.segments[0], 'base64');
  const documentBytes = Buffer.from(request.document, 'base64');
  const segment = JSON.parse(segmentBytes.toString('utf8'));
  const documentHash = sha256(documentBytes);
  const segmentHash = sha256(segmentBytes);
  expect(JSON.parse(documentBytes.toString('utf8')).schemaVersion).toBe(5);
  // A v5 document with ordinary edits still uses the canonical v2 evidence schema. Forcing a v4
  // evidence header would hide the real contract that the suggestion/restore bindings must accept.
  expect(segment).toMatchObject({
    evidenceSchema: 'ductus-evidence-segment-v2', documentId: request.documentId,
    captureContext: { transactionFormat: 'ductus-edit-steps-v5' }, finalDocumentHash: documentHash,
  });
  expect(Number.isSafeInteger(result.revision)).toBe(true);
  expect(result.revision).toBe(request.baseRevision + 1);
  expect(result).toMatchObject({
    status: expect.stringMatching(/^(committed|duplicate)$/),
    receipt: { status: 'signed', signedReceipt: { payload: {
      documentId: request.documentId, clientTransactionId: request.clientTransactionId,
      revision: result.revision, segmentHash,
    } } },
  });
  return {
    documentId: request.documentId as string, document: request.document as string,
    revision: result.revision as number, documentHash, segmentHash, segment,
  };
}

function readReplay(page: Page, documentId: string) {
  // The actual authenticated page supplies its cookie and Origin, just as the replay reader does.
  return page.evaluate(async (documentId) => {
    const response = await fetch('/api/v1/evidence/replay', {
      method: 'POST', headers: { 'content-type': 'application/json', 'ductus-protocol': '1' },
      body: JSON.stringify({ documentId, from: 0 }),
    });
    return { status: response.status, body: await response.json() };
  }, documentId);
}

async function inspectReplay(page: Page, role: 'student' | 'teacher', path: string, before: string, replacement: string, later: string, restoreLabel: string) {
  await page.goto(path);
  await expect(page.getByRole('heading', { name: role === 'student' ? 'Reprodukcija rada' : replayText.title, exact: true })).toBeVisible();
  const open = page.getByRole('button', { name: replayText.popOpen, exact: true });
  await expect(open).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(replayText.error, { exact: true })).toHaveCount(0);
  await expect(page.getByText(replayText.empty, { exact: true })).toHaveCount(0);
  const overview = page.locator('[data-made]');
  await expect(overview).toBeVisible();
  const panel = page.locator('[data-session-panel]');
  const lastSession = overview.locator('button[aria-pressed]').last();
  await lastSession.click();
  await expect(panel.locator('[data-work-scroll]')).toContainText(later.trim());
  await page.reload();
  await lastSession.click();
  await expect(panel.locator('[data-work-scroll]')).toContainText(later.trim(), { timeout: 30_000 });
  await overview.getByRole('radio', { name: 'Sesije' }).press('ArrowRight');
  await expect(overview.getByRole('radio', { name: 'Tjedni' })).toBeChecked();
  await overview.getByRole('radio', { name: 'Tjedni' }).press('ArrowLeft');
  await expect(page.locator('[data-moment="suggestion"]')).toBeVisible();
  await page.locator('html').evaluate(root => root.setAttribute('data-theme', 'dark'));
  await expect(page.locator('[data-shell]')).toHaveCSS('background-color', 'rgb(25, 26, 26)');
  await expect(overview).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  if (process.env.REPLAY_SHOTS) {
    await page.mouse.move(0, 0);
    await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0); });
    await page.screenshot({ fullPage: true, path: process.env.REPLAY_SHOTS + '/' + role + '.png' });
  }
  await panel.getByRole('tab', { name: /^Promjene/ }).click();
  await expect(panel.getByText('Vrsta dokaza: opaženo.', { exact: true }).first()).toBeVisible();
  if (process.env.REPLAY_SHOTS) {
    await panel.screenshot({ path: process.env.REPLAY_SHOTS + '/' + role + '-changes.png' });
  }
  await panel.getByRole('tab', { name: 'Tekst', exact: true }).click();
  await open.click();
  const player = page.getByRole('dialog', { name: replayText.popTitle, exact: true });
  await expect(player.getByRole('group', { name: replayText.controlsLabel, exact: true })).toBeVisible();
  // The rows of the sessions stay closed under the track until they are asked for.
  const rows = player.locator('button[aria-controls="rp-lanes"]');
  await expect(rows).toHaveAttribute('aria-pressed', 'false');
  await rows.click();
  await expect(rows).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(player).toBeHidden();
  // Opening the timeline now exposes the annotated rail and its legend directly.
  await page.locator('[data-replay-story] > summary').click();
  await page.getByRole('heading', { name: trackMessages.timeline, exact: true }).click();
  await expect(page.getByRole('group', { name: railMessages.legendLabel, exact: true })).toBeVisible();

  // The legend seeks the annotated event through the same controls for both roles. The picker
  // also works when adjacent marks have been packed together on a narrow rail.
  for (const [legend, annotation, document] of [
    [railMessages.legendSuggestion, 'Prihvaćen prijedlog nastavnika', replacement],
    [railMessages.legendRestore, restoreLabel, before],
  ] as const) {
    await page.getByRole('button', { name: legend, exact: true }).click();
    const mark = page.locator('[data-picker="legend"]').getByRole('button');
    // A restore replaces the complete paragraph in several steps. All of them
    // belong to one confirmed segment. Its last step shows the restored text.
    const restoring = legend === railMessages.legendRestore;
    await expect(mark).toHaveCount(restoring ? 3 : 1);
    for (const item of await mark.all()) await expect(item).toContainText(annotation);
    await mark.last().click();
    await page.getByRole('button', { name: /^Otvori promjenu \d+ u reprodukciji$/ }).click();
    await expect(player).toBeVisible();
    const sheet = player.getByRole('document');
    if (!restoring) {
      await expect(sheet.locator('del')).toBeVisible();
      await expect(sheet.locator('ins')).toBeVisible();
    }
    // At the selected change the sheet also displays the removed text, crossed out. Read the
    // current text from a detached copy; keep those visible decorations in the actual player. Only the
    // paragraphs of the work are read: the sheet is a page now, with its number at the foot.
    await expect.poll(() => sheet.evaluate((element) => {
      const current = element.cloneNode(true) as HTMLElement;
      current.querySelectorAll('del').forEach((removed) => removed.remove());
      return [...current.querySelectorAll('[data-node-id]')].map((paragraph) => paragraph.textContent?.trim());
    })).toEqual([document]);
    await expect(player.locator('[data-rp-mobile-row]')).toContainText(annotation);
    await page.keyboard.press('Escape');
    await expect(player).toBeHidden();
  }
  await page.getByRole('button', { name: /^Otvori promjenu \d+ u reprodukciji$/ }).click();
  await player.getByRole('button', { name: replayText.last, exact: true }).click();
  await expect(player.getByRole('document').locator('[data-node-id]')).toHaveText([before + later]);
  await expect(player.locator('[data-rp-mobile-row]')).not.toContainText('Prihvaćen prijedlog');
  await expect(player.locator('[data-rp-mobile-row]')).not.toContainText('Vraćena verzija');
}

// Real producers, no injected replay pages or forged evidence: the teacher proposes a replacement,
// the student accepts and restores through the delivered editor, and both roles read those exact
// signed segments. Each run owns a fresh synthetic work; the shared demo work remains available.
test('REPLAY-PRODUCERS: prihvaćeni prijedlog i vraćena verzija imaju iste točne oznake za studenta i nastavnika', async ({ browser }) => {
  test.setTimeout(240_000);
  const run = randomUUID().slice(0, 8);
  const before = `U oglednom vrtu raste stablo (${run}).`;
  const replacement = `U oglednom vrtu raste jabuka (${run}).`;
  const secondReplacement = `U oglednom vrtu raste kruška (${run}).`;
  const later = ' Student zasebno dodaje opažanje.';
  const comment = `Predložena izmjena za sintetički rad ${run}.`;
  const teacherContext = await browser.newContext({ baseURL: webOrigin, viewport: { width: 1440, height: 1000 } });
  const studentContext = await browser.newContext({ baseURL: webOrigin, viewport: { width: 1440, height: 1000 } });
  let completed = false;

  try {
    const teacher = await teacherContext.newPage();
    const student = await studentContext.newPage();
    await signInThroughPreloader(teacher, 'demo-teacher');
    await expect(teacher).toHaveURL(`${webOrigin}${demoTeacherHome}`);
    await expectDemoSession(teacher, 'teacher');
    const { assignmentId, code } = await createFreshAssignment(teacher, {
      courseName: `Ogledni kolegij reprodukcije ${run}`, title: `Ogledni zadatak reprodukcije ${run}`,
    });
    await signInUnenrolledStudent(student);
    const workPath = await enrolFirstCourseAndStartWork(student, code, assignmentId);
    await dismissGuide(student);

    await test.step('Prazan rad ima papir i pregled bez sesija', async () => {
      const blank = await studentContext.newPage();
      await blank.goto(`${workPath}/reprodukcija`);
      const empty = blank.locator('[data-empty-replay]');
      await expect(empty.locator('article.sheet')).toBeVisible({ timeout: 30_000 });
      await expect(empty.locator('[data-session-panel] [data-node-id]')).toHaveCount(0);
      await expect(empty.locator('input[type=range], [data-moment]')).toHaveCount(0);
      if (process.env.REPLAY_SHOTS) {
        await blank.screenshot({ fullPage: true, path: process.env.REPLAY_SHOTS + '/empty.png' });
      }
      await blank.close();
    });

    const original = await test.step('Student zapisuje početnu v5 verziju i dobiva potvrdu spremanja', async () => {
      await editorOf(student).click();
      const [response] = await Promise.all([waitForCommit(student, before), student.keyboard.insertText(before)]);
      const result = await committed(response);
      await saved(student);
      await expect(editorOf(student)).toHaveText(before);
      return result;
    });
    const { documentId } = original;

    const proposal = await test.step('Prijavljeni nastavnik stvara stvarni komentar s prijedlogom na toj verziji', async () => {
      await student.locator('[data-rail-open="history"]').click();
      const history = student.getByRole('dialog', { name: 'Povijest rada', exact: true });
      await history.getByRole('button').filter({ has: student.getByText(`Verzija ${original.revision}`, { exact: true }) }).click();
      await student.getByRole('dialog').getByRole('button', { name: 'Tekst verzije', exact: true }).click();
      const sharing = student.getByRole('region', { name: 'Dijeljenje s nastavnikom' });
      const recipients = sharing.getByRole('combobox');
      await expect(recipients.locator('option')).toHaveCount(2);
      await recipients.selectOption({ index: 1 });
      await sharing.getByRole('button', { name: /^Podijeli verziju/ }).click();
      await expect(sharing.getByRole('status')).toContainText(`Verzija ${original.revision} podijeljena`);
      await student.keyboard.press('Escape');
      await expect(sharing).toHaveCount(0);
      await expect.poll(async () => {
        const live = await teacher.request.get(`/api/v1/teacher/works/${encodeURIComponent(documentId)}/live`, {
          headers: { 'ductus-protocol': '1' },
        });
        return live.status() === 200 ? sha256(await live.body()) : null;
      }, { timeout: 30_000 }).toBe(original.documentHash);
      const paragraph = editorOf(student).locator('p[data-node-id]').filter({ hasText: before });
      const nodeId = await paragraph.getAttribute('data-node-id');
      if (!isNodeId(nodeId)) throw new Error('Početni odlomak nema valjan identifikator.');
      expect(await paragraph.innerText()).toBe(before);
      const anchor = createTextAnchor({ nodeId, nodeText: before, start: 0, end: before.length });
      const created = await postFromPage(teacher, '/api/v1/comments/create', {
        documentId, revision: original.revision, body: comment, kind: 'sugg', anchor, suggestion: replacement,
      }, `shared:${original.documentHash}`);
      expect(created.status, JSON.stringify(created.body)).toBe(200);
      expect(created.body).toMatchObject({ id: expect.any(String) });
      const listed = await postFromPage(teacher, '/api/v1/comments/list', { documentId });
      expect(listed.status).toBe(200);
      const row = listed.body.comments.find((item: { threadId: string; position: number }) => item.threadId === created.body.id && item.position === 1);
      expect(row).toMatchObject({
        authorRole: 'teacher', revision: original.revision, body: comment, anchor,
        suggestion: { suggestionId: expect.any(String), text: replacement, state: 'pending' },
      });
      return { id: row.suggestion.suggestionId as string, threadId: created.body.id as string, anchor };
    });

    const secondProposal = await test.step('Nastavnik stvara drugi stvarni prijedlog za istu početnu verziju', async () => {
      // The comments panel has one busy state. A standalone proposal has its existing separate
      // card, while both cards use the same production host and isolated editor.
      const created = await postFromPage(teacher, '/api/v1/collaboration/suggestions/shared', {
        documentId, revision: original.revision, anchor: proposal.anchor, text: secondReplacement,
      });
      expect(created.status, JSON.stringify(created.body)).toBe(200);
      expect(created.body).toEqual({ suggestionId: expect.any(String), baseHash: original.documentHash });
      expect(created.body.suggestionId).not.toBe(proposal.id);
      return { id: created.body.suggestionId as string };
    });

    const accepted = await test.step('Kasni prihvat A čeka zauzetu karticu B i nakon njezine mrežne pogreške dobiva točan potpisani segment', async () => {
      await student.reload();
      await expect(editorOf(student)).toBeEditable({ timeout: 30_000 });
      await dismissGuide(student);
      await openStudentPanel(student);
      const card = student.locator('[data-comments-root] [data-cid]').filter({ hasText: comment });
      await expect(card).toHaveAttribute('data-cid', proposal.threadId);
      const secondCard = student.getByRole('region', { name: editorSuggestionsHr.title, exact: true })
        .getByRole('article').filter({ hasText: secondReplacement });
      await expect(secondCard).toHaveAttribute('data-state', 'pending');
      const acceptUrl = `${webOrigin}/api/v1/suggestions/accept`;
      const acceptRequests = new Map<string, number>();
      const commitRequests: NetworkRequest[] = [];
      const countCommit = (request: NetworkRequest) => {
        if (request.method() === 'POST' && ['/api/v1/evidence/commit', '/api/v1/evidence/commit/v4']
          .some((path) => request.url() === `${webOrigin}${path}`) && request.postDataJSON().documentId === documentId) commitRequests.push(request);
      };
      student.on('request', countCommit);
      const observed = await observeAcceptanceConsumption(student, proposal.id);
      let delivered = false;
      let secondAborted = false;
      let held: { route: Route; response: APIResponse } | undefined;
      let heldSecond: Route | undefined;
      let hold!: (value: { route: Route; response: APIResponse }) => void;
      let refuse!: (error: unknown) => void;
      const serverAccepted = new Promise<{ route: Route; response: APIResponse }>((resolve, reject) => { hold = resolve; refuse = reject; });
      let holdSecond!: (route: Route) => void;
      let refuseSecond!: (error: unknown) => void;
      const secondRequested = new Promise<Route>((resolve, reject) => { holdSecond = resolve; refuseSecond = reject; });
      await student.route(acceptUrl, async (route) => {
        try {
          expect(route.request().method()).toBe('POST');
          const body = route.request().postDataJSON();
          expect([proposal.id, secondProposal.id]).toContain(body.suggestionId);
          expect(body).toEqual({ suggestionId: body.suggestionId });
          acceptRequests.set(body.suggestionId, (acceptRequests.get(body.suggestionId) ?? 0) + 1);
          expect(acceptRequests.get(body.suggestionId)).toBe(1);
          if (body.suggestionId === secondProposal.id) {
            // Hold B before the server. Its eventual transport failure cannot create a second
            // accepted server decision against A's original base.
            heldSecond = route;
            holdSecond(route);
          } else {
            // A is the real authenticated server transaction. Only delivery of its exact
            // response is held; no accepted result, document or evidence is manufactured.
            held = { route, response: await route.fetch() };
            hold(held);
          }
        } catch (error) {
          if (held) refuseSecond(error); else refuse(error);
          await route.abort();
        }
      });
      let answer: Response, response: Response;
      try {
        await card.getByRole('button', { name: commentsHr.suggestion.accept, exact: true }).click();
        await expect(editorOf(student)).not.toBeEditable();
        held = await serverAccepted;
        expect(held.response.status(), await held.response.text()).toBe(200);
        // The existing 20 s deadline releases A's editor without delivering A's response.
        // B can then acquire the same editor through its independently actionable card.
        await expect.poll(() => editorOf(student).isEditable(), { timeout: 25_000 }).toBe(true);
        await expect(editorOf(student)).toHaveText(before);
        await secondCard.getByRole('button', { name: editorSuggestionsHr.accept, exact: true }).click();
        heldSecond = await secondRequested;
        await expect(editorOf(student)).not.toBeEditable();
        [answer] = await Promise.all([
          student.waitForResponse((value) => isPost(value, '/api/v1/suggestions/accept')
            && value.request().postDataJSON().suggestionId === proposal.id),
          held.route.fulfill({ response: held.response }).then(() => { delivered = true; }),
        ]);
        expect(await answer.finished()).toBeNull();
        await expect.poll(observed.consumed).toBe(true);
        await expect(editorOf(student)).not.toBeEditable();
        await expect(editorOf(student)).toHaveText(before);
        // Only the chosen action changes its label. Both decisions must stay locked.
        await expect(secondCard.getByRole('button')).toHaveCount(2);
        await expect(secondCard.getByRole('button', { name: editorSuggestionsHr.sending, exact: true })).toBeDisabled();
        await expect(secondCard.getByRole('button', { name: editorSuggestionsHr.reject, exact: true })).toBeDisabled();
        expect(commitRequests).toHaveLength(0);
        // A's real response has reached its continuation while B still holds isolation. Only
        // now does B fail; A must survive that contention and resume without another accept POST.
        [response] = await Promise.all([
          waitForCommit(student, replacement, documentId),
          student.waitForEvent('requestfailed', { predicate: (request) => request.url() === acceptUrl
            && request.method() === 'POST' && request.postDataJSON().suggestionId === secondProposal.id }),
          heldSecond.abort('connectionreset').then(() => { secondAborted = true; }),
        ]);
        await expect(secondCard.getByRole('alert')).toHaveText(editorSuggestionsHr.errors.unavailable);
        await expect(secondCard).toHaveAttribute('data-state', 'pending');
        expect(acceptRequests).toEqual(new Map([[proposal.id, 1], [secondProposal.id, 1]]));
        // Protocol negotiation or a pending signature may resend the same envelope. Every
        // send must still carry this one transaction, base, document and evidence segment.
        expect(commitRequests.length).toBeGreaterThan(0);
        for (const request of commitRequests) expect(request.postDataJSON()).toEqual(response.request().postDataJSON());
      } finally {
        if (held && !delivered) await held.route.abort().catch(() => {});
        if (heldSecond && !secondAborted) await heldSecond.abort().catch(() => {});
        await student.unroute(acceptUrl);
        student.off('request', countCommit);
        await observed.restore();
      }
      expect(answer.status(), await answer.text()).toBe(200);
      const applied = await answer.json();
      expect(applied).toMatchObject({
        suggestionId: proposal.id, state: 'accepted', baseHash: original.documentHash,
        change: { source: 'teacher-suggestion', suggestionId: proposal.id, nodeId: proposal.anchor.nodeId,
          start: 0, end: before.length, removed: before, inserted: replacement },
      });
      const result = await committed(response);
      expect(result.revision).toBe(original.revision + 1);
      expect(result.document).toBe(Buffer.from(applied.text, 'utf8').toString('base64'));
      expect(result.segment.initialDocumentHash).toBe(original.documentHash);
      expect(result.segment.events).toHaveLength(1);
      expect(result.segment.events[0]).toMatchObject({
        source: 'unattributed', beforeDocumentHash: original.documentHash, afterDocumentHash: result.documentHash,
      });
      await saved(student);
      await expect(editorOf(student)).toHaveText(replacement);
      await expect(card).toContainText(commentsHr.suggestion.accepted);
      const listed = await postFromPage(teacher, '/api/v1/suggestions/list', { documentId });
      expect(listed.status).toBe(200);
      expect(listed.body.suggestions).toEqual(expect.arrayContaining([
        expect.objectContaining({ suggestionId: proposal.id, state: 'accepted', baseHash: original.documentHash }),
        expect.objectContaining({ suggestionId: secondProposal.id, state: 'pending', baseHash: original.documentHash, decidedWindow: null }),
      ]));
      return result;
    });

    const restored = await test.step('Student kroz povijest vraća početnu verziju s istim identifikatorima i sadržajem', async () => {
      // History is read when its host mounts. Reopening also proves the accepted snapshot survived.
      await student.reload();
      await expect(editorOf(student)).toBeEditable({ timeout: 30_000 });
      await dismissGuide(student);
      await expect(editorOf(student)).toHaveText(replacement);
      await student.locator('[data-rail-open="history"]').click();
      const history = student.getByRole('dialog', { name: 'Povijest rada', exact: true });
      await expect(history).toBeVisible();
      await history.getByRole('button').filter({ has: student.getByText(`Verzija ${original.revision}`, { exact: true }) }).click({ timeout: 15_000 });
      const restore = student.getByRole('dialog').getByRole('button', { name: 'Vrati ovu verziju', exact: true });
      await expect(restore).toBeEnabled();
      const [response, annotation] = await Promise.all([
        waitForCommit(student, before, documentId),
        student.waitForResponse((response) => isPost(response, `/api/v1/works/${encodeURIComponent(documentId)}/restores`), { timeout: 30_000 }),
        restore.click(),
      ]);
      const result = await committed(response);
      expect(result.revision).toBe(accepted.revision + 1);
      expect(result.document).toBe(original.document);
      expect(result.segment.initialDocumentHash).toBe(accepted.documentHash);
      expect(result.segment.events).toHaveLength(1);
      expect(result.segment.events[0]).toMatchObject({
        source: 'unattributed', beforeDocumentHash: accepted.documentHash, afterDocumentHash: original.documentHash,
      });
      expect(annotation.request().postDataJSON()).toEqual({ fromRevision: original.revision, revision: result.revision });
      expect(annotation.status(), await annotation.text()).toBe(200);
      expect(await annotation.json()).toEqual({ outcome: expect.stringMatching(/^(recorded|already_recorded)$/), revision: result.revision });
      await saved(student);
      await expect(student.locator(`[data-restored-from="${original.revision}"][data-confirmed="true"]`)).toBeVisible();
      await student.keyboard.press('Escape');
      await expect(student.getByRole('dialog')).toHaveCount(0);
      await expect(editorOf(student)).toHaveText(before);
      return result;
    });

    const ordinary = await test.step('Kasnije pisanje ostaje zaseban događaj bez oznake vraćanja ili prijedloga', async () => {
      await editorOf(student).click();
      await student.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
      const [response] = await Promise.all([waitForCommit(student, later, documentId), student.keyboard.insertText(later)]);
      const result = await committed(response);
      expect(result.revision).toBe(restored.revision + 1);
      expect(result.segment.initialDocumentHash).toBe(restored.documentHash);
      await saved(student);
      await expect(editorOf(student)).toHaveText(before + later);
      return result;
    });

    await test.step('Obje uloge dobivaju iste oznake uz točne potvrđene segmente i mogu otvoriti svako označeno stanje', async () => {
      await submitForReplay(student, documentId, ordinary.revision);
      const own = await readReplay(student, documentId);
      const teachers = await readReplay(teacher, documentId);
      expect(own.status).toBe(200);
      expect(teachers.status).toBe(200);
      expect(teachers.body).toEqual(own.body);
      expect(own.body).toMatchObject({
        replayFormat: 'ductus-evidence-replay-v1', next: null, head: { segmentHash: ordinary.segmentHash },
        restores: { [restored.segmentHash]: { kind: 'restore', revision: restored.revision, restoredFromRevision: original.revision } },
        suggestions: { [accepted.segmentHash]: {
          kind: 'accepted_suggestion', suggestionId: proposal.id, authorRole: 'teacher', beforeRevision: original.revision, anchor: proposal.anchor,
        } },
      });
      expect(Object.keys(own.body.restores)).toEqual([restored.segmentHash]);
      expect(Object.keys(own.body.suggestions)).toEqual([accepted.segmentHash]);
      expect(own.body.segments.map((value: string) => sha256(Buffer.from(value, 'utf8'))))
        .toEqual([original.segmentHash, accepted.segmentHash, restored.segmentHash, ordinary.segmentHash]);
      const restoreLabel = `Vraćena verzija ${original.revision} kao verzija ${restored.revision}`;
      await inspectReplay(student, 'student', `${workPath}/reprodukcija`, before, replacement, later, restoreLabel);
      await inspectReplay(teacher, 'teacher', app(`/nastavnik/rad/${encodeURIComponent(documentId)}/reprodukcija`), before, replacement, later, restoreLabel);
    });
    completed = true;
  } finally {
    const closed = await Promise.allSettled([teacherContext.close(), studentContext.close()]);
    // Keep an assertion or timeout as the primary failure; cleanup still fails an otherwise successful run.
    if (completed) {
      const failed = closed.find((result) => result.status === 'rejected');
      if (failed?.status === 'rejected') throw failed.reason;
    }
  }
});
