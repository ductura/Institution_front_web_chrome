import { createHash, createPublicKey, randomUUID, verify } from 'node:crypto';

import { expect, test, type Response } from '@playwright/test';

import { createTextAnchor } from '../../packages/editor-core/src/document/collaboration/anchor';
import { isNodeId } from '../../packages/editor-core/src/document/document/schema';
import { canonicalizeJcs } from '../../packages/editor-core/src/document/forensics/jcs';
import { webOrigin } from './stog';
import { UNCONFIRMED_V2, journalHolds, describePageOnFailure, dismissGuide, openStudentPanel, signInDemoStudent, signInThroughPreloader } from './student';
import { createFreshAssignment, enrolAndStartWork, int03Names, postFromPage } from './svjez-zadatak';

describePageOnFailure();

// ZLATNI PUT 1/3 (E2E-ZLATNI-PUT): the student's way, in one test on invented data: sign-in through AAI@EduHr, enrolment
// and the new work, writing, the server's confirmation of the save, the declaration, the submission and its signed
// receipt. It is INT-03 and the INT-14 checks, kept whole; the file name starts with 1 because the mentor's path
// (2) reads the submission this test leaves, and Playwright runs the files in name order.

const SHA256_HEX = /^[0-9a-f]{64}$/;
const RECEIPT_SCHEMA = 'ductus-submission-receipt-v2';

type ReceiptKey = {
  keyId: string;
  keyVersion: string;
  evidenceDomainId: string;
  keyBase64Url: string;
};

function isPost(response: Response, url: string) {
  return response.url() === url && response.request().method() === 'POST';
}

async function expectHttp200(response: Response, operation: string) {
  if (response.status() === 200) return;
  const error = await response.json().catch(() => null);
  const detail = [error?.status, error?.stage, error?.reason]
    .filter((value) => typeof value === 'string').join(', ');
  expect(response.status(), `${operation}: HTTP ${response.status()}${detail ? ` (${detail})` : ''}`).toBe(200);
}

test('ZLATNI PUT student (INT-03): prijava, rad, pisanje, spremanje, predaja i potvrda; student sinkronizira odlomke, potvrdi Izjavu i preda rad', async ({ page, browser }) => {
  const runId = randomUUID();
  const unconfirmed = `${UNCONFIRMED_V2} (${runId}).`;
  const heldCommits: Array<{ abort: () => Promise<void> }> = [];
  const paragraphs = [
    `U oglednom vrtu kompostiramo lišće (${runId}).`,
    `U drugom odlomku pratimo promjene u kompostu (${runId}).`,
  ] as const;
  const editor = page.getByRole('textbox', { name: 'Tekst rada', exact: true });
  const statusBar = page.locator('footer[aria-label="Stanje rada"]');

  // SKP-5: a submission is final, so INT-03 submits a work of its own run, never the seed's shared
  // demo work that VS-1, INT-13, INT-20 and the headings test write in. The assignment has the seed
  // assignment's settings (a seminar paper, AI partly allowed), so the same declaration step follows.
  const { assignmentId, code } = await test.step('Nastavnik kolegija stvara zadatak ovog pokretanja', async () => {
    const teacher = await browser.newContext({ baseURL: webOrigin });
    try {
      const teacherPage = await teacher.newPage();
      await signInThroughPreloader(teacherPage, 'demo-teacher');
      const fresh = await createFreshAssignment(teacherPage, {
        ...int03Names(new Date(), runId),
        workType: 'seminar_paper', aiPolicy: 'partially_allowed', aiPurposes: ['proofreading', 'literature_search'],
      });
      // New assignments default to optional on the server. INT-03 exercises a required declaration.
      const rule = await teacherPage.evaluate(async (id) => {
        const response = await fetch(`/api/v1/teacher/assignments/${id}/declaration-required`, {
          method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ required: true }),
        });
        return { status: response.status, body: await response.json() };
      }, fresh.assignmentId);
      expect(rule).toMatchObject({ status: 200, body: { required: true } });
      return fresh;
    } finally {
      await teacher.close();
    }
  });

  const workPath = await test.step('Prijava preko AAI@EduHr, upis kodom i otvaranje novog rada', async () => {
    await signInDemoStudent(page);
    return enrolAndStartWork(page, code, assignmentId);
  });
  const submissionPath = `${workPath}/predaja`;

  const savedWork = await test.step('Upis dvaju odlomaka i potvrda spremanja te snimke', async () => {
    // The first-steps guide is a dialog on a scrim 700 ms after the editor opens; it would take the clicks below.
    await dismissGuide(page);
    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
    const [commit] = await Promise.all([
      page.waitForResponse((response) => {
        if (!isPost(response, `${webOrigin}/api/v1/evidence/commit`) || [202, 426].includes(response.status())) {
          return false;
        }
        const document = response.request().postDataJSON()?.document;
        if (typeof document !== 'string') return false;
        const snapshot = Buffer.from(document, 'base64').toString('utf8');
        return paragraphs.every((paragraph) => snapshot.includes(paragraph));
      }, { timeout: 30_000 }),
      (async () => {
        for (const paragraph of paragraphs) {
          await page.keyboard.press('Enter');
          await page.keyboard.insertText(paragraph);
        }
      })(),
    ]);
    await expectHttp200(commit, 'Spremanje obaju odlomaka');
    const request = commit.request().postDataJSON();
    const saved = await commit.json();
    expect(saved).toMatchObject({
      status: expect.stringMatching(/^(committed|duplicate)$/),
      receipt: {
        status: 'signed',
        signedReceipt: {
          payload: {
            documentId: request.documentId,
            clientTransactionId: request.clientTransactionId,
            revision: saved.revision,
            segmentHash: expect.stringMatching(SHA256_HEX),
          },
        },
      },
    });
    expect(Number.isSafeInteger(saved.revision)).toBe(true);
    expect(saved.revision).toBeGreaterThan(0);
    await expect(statusBar.locator('[data-tone]').first()).toHaveText('Spremljeno na poslužitelju', { timeout: 30_000 });
    return {
      revision: saved.revision as number,
      documentId: request.documentId as string,
      documentHash: createHash('sha256').update(Buffer.from(request.document, 'base64')).digest('hex'),
      headSegmentHash: saved.receipt.signedReceipt.payload.segmentHash as string,
    };
  });
  const { revision } = savedWork;

  await test.step('Student dijeli spremljenu reviziju s nastavnikom i odgovara na njegov prijedlog', async () => {
    const teacher = await browser.newContext({ baseURL: webOrigin });
    try {
      const teacherPage = await teacher.newPage();
      await signInThroughPreloader(teacherPage, 'demo-teacher');
      const { documentId } = savedWork;
      const question = `Koje ste lišće koristili za kompost (${runId})?`;
      const answer = `Koristili smo lišće jabuke (${runId}).`;
      const replacement = `U oglednom vrtu kompostiramo lišće jabuke (${runId}).`;
      const livePath = `/api/v1/teacher/works/${encodeURIComponent(documentId)}/live`;
      const readLive = () => teacherPage.request.get(livePath, { headers: { 'ductus-protocol': '1' } });
      expect((await readLive()).status()).toBe(204);
      const refused = await postFromPage(teacherPage, '/api/v1/comments/create', {
        documentId, revision, body: question, anchor: null,
      });
      expect(refused.status, JSON.stringify(refused.body)).toBe(422);
      const privateComments = await postFromPage(teacherPage, '/api/v1/comments/list', { documentId });
      expect(privateComments.status).toBe(200);
      expect(privateComments.body.comments).toEqual([]);

      await page.locator('[data-rail-open="history"]').click();
      const history = page.getByRole('dialog', { name: 'Povijest rada', exact: true });
      await history.getByRole('button').filter({ has: page.getByText(`Verzija ${revision}`, { exact: true }) }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Tekst verzije', exact: true }).click();
      const sharing = page.getByRole('region', { name: 'Dijeljenje s nastavnikom' });
      const recipients = sharing.getByRole('combobox');
      await expect(recipients.locator('option')).toHaveCount(2);
      const [teacherId] = await recipients.selectOption({ index: 1 });
      expect(teacherId).toBeTruthy();
      const [shared] = await Promise.all([
        page.waitForResponse(response => isPost(response, `${webOrigin}/api/v1/student/works/${encodeURIComponent(documentId)}/revision-shares`)),
        sharing.getByRole('button', { name: /^Podijeli verziju/ }).click(),
      ]);
      expect(shared.status(), await shared.text()).toBe(201);
      expect(shared.request().postDataJSON()).toMatchObject({ teacherId, revision, requestKey: expect.any(String) });
      expect(await shared.json()).toMatchObject({ teacherId, revision, shareId: expect.any(String) });
      await expect(sharing.getByRole('status')).toContainText(`Verzija ${revision} podijeljena`);
      await page.keyboard.press('Escape');
      await expect(sharing).toHaveCount(0);
      await expect.poll(async () => {
        const live = await readLive();
        return {
          status: live.status(),
          state: live.headers()['ductus-live-state'],
          revision: live.headers()['ductus-live-revision'],
          hash: createHash('sha256').update(await live.body()).digest('hex'),
        };
      }, { timeout: 30_000 }).toEqual({
        status: 200, state: 'shared', revision: String(revision), hash: savedWork.documentHash,
      });

      const paragraph = editor.locator('p[data-node-id]').filter({ hasText: paragraphs[0] });
      const nodeId = await paragraph.getAttribute('data-node-id');
      if (!isNodeId(nodeId)) throw new Error('Spremljeni odlomak nema valjan identifikator.');
      await expect(paragraph).toHaveText(paragraphs[0]);
      const anchor = createTextAnchor({ nodeId, nodeText: paragraphs[0], start: 0, end: paragraphs[0].length });
      const created = await postFromPage(teacherPage, '/api/v1/comments/create', {
        documentId, revision, body: question, kind: 'sugg', anchor, suggestion: replacement,
      }, `shared:${savedWork.documentHash}`);
      expect(created.status, JSON.stringify(created.body)).toBe(200);
      expect(created.body).toMatchObject({ id: expect.any(String) });
      const threadId = created.body.id as string;

      // Reopen the saved draft to fetch the mentor's new thread before the simulated outage.
      await page.reload();
      await expect(editor).toBeEditable({ timeout: 30_000 });
      await dismissGuide(page);
      await expect(editor).toContainText(paragraphs[0]);
      await openStudentPanel(page);
      const card = page.locator('[data-comments-root] [data-cid]').filter({ hasText: question });
      await expect(card).toBeVisible({ timeout: 15_000 });
      await expect(card).toHaveAttribute('data-cid', threadId);
      await expect(card.locator('[data-suggestion="pending"]')).toBeVisible();
      await expect(card.getByText(replacement, { exact: true })).toBeVisible();
      await expect(editor).not.toContainText(replacement);
      await card.locator('[data-act="reply"]').click();
      await card.getByRole('textbox').fill(answer);
      const [reply] = await Promise.all([
        page.waitForResponse((response) => isPost(response, `${webOrigin}/api/v1/comments/reply`)),
        card.getByRole('textbox').press('Control+Enter'),
      ]);
      await expectHttp200(reply, 'Odgovor studenta');
      expect(reply.request().postDataJSON()).toMatchObject({ threadId, body: answer });
      await expect(card.getByText(answer, { exact: true })).toBeVisible();

      const listed = await postFromPage(teacherPage, '/api/v1/comments/list', { documentId });
      expect(listed.status).toBe(200);
      expect(listed.body.comments).toEqual(expect.arrayContaining([
        expect.objectContaining({
          threadId, position: 1, authorRole: 'teacher', body: question, revision, anchor,
          suggestion: { suggestionId: expect.any(String), text: replacement, state: 'pending' },
        }),
        expect.objectContaining({ threadId, position: 2, authorRole: 'student', body: answer, revision }),
      ]));
    } finally {
      await teacher.close();
    }
  });

  await test.step('INT-14: lokalna verzija V2 ostaje na uređaju jer poslužitelj ne odgovara', async () => {
    // The commit of V2 reaches the network, but its answer never comes back (A08, N03): the device
    // keeps V2, the server keeps V1. The held requests are aborted once the work is submitted.
    await page.route(`${webOrigin}/api/v1/evidence/commit`, async (route) => {
      heldCommits.push(route);
    });
    const [held] = await Promise.all([
      page.waitForRequest((request) => request.url() === `${webOrigin}/api/v1/evidence/commit`
        && request.method() === 'POST', { timeout: 30_000 }),
      (async () => {
        await editor.click();
        await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
        // A separate Enter can autosave an empty paragraph as the first held request.
        await page.keyboard.insertText(' ' + unconfirmed);
      })(),
    ]);
    const document = held.postDataJSON()?.document;
    if (typeof document === 'string') {
      expect(Buffer.from(document, 'base64').toString('utf8')).toContain(UNCONFIRMED_V2);
    }
    await expect(editor).toContainText(unconfirmed);
    // While the commit is held the chip says "Sprema se…"; the device's journal is the evidence.
    await expect.poll(() => journalHolds(page, unconfirmed), { message: 'V2 u lokalnom dnevniku (IndexedDB)' }).toBe(true);
  });

  const work = await test.step('Potvrda Izjave i pregled spremljenih odlomaka prije predaje', async () => {
    await dismissGuide(page);
    // ED-PREDAJA: "Predaj rad" in the top bar (the prototype's header, nf2.js header()) opens the editor's
    // submission dialog. Checks and the declaration share the first screen. The link opens from the keyboard.
    // The dialog reads the server's revision when it opens, as step 4 ("slanje") does.
    const submitLink = page.getByRole('banner', { name: 'Zadatak i prikaz' }).getByRole('link', { name: 'Predaj rad: 1 stvar prije predaje', exact: true });
    await expect(submitLink).toHaveAttribute('href', submissionPath);
    await submitLink.focus();
    await expect(submitLink).toBeFocused();
    const [opened] = await Promise.all([
      page.waitForResponse((response) => isPost(response, `${webOrigin}/api/v1/evidence/open`)
        && response.request().postDataJSON()?.assignmentId === assignmentId),
      page.keyboard.press('Enter'),
    ]);
    await expect(page).toHaveURL(workPath);
    await expectHttp200(opened, 'Čitanje spremljene revizije za predaju');
    const body = await opened.json();
    expect(body).toMatchObject({
      status: 'opened',
      workSchemaVersion: 5,
      submitted: false,
      currentRevision: revision,
      documentId: savedWork.documentId,
      documentHash: savedWork.documentHash,
      headSegmentHash: savedWork.headSegmentHash,
    });

    // The dialog submits the server's snapshot it read: both paragraphs are in it, and the hash of
    // those bytes is the saved one.
    const snapshot = Buffer.from(body.document, 'base64');
    expect(createHash('sha256').update(snapshot).digest('hex')).toBe(savedWork.documentHash);
    for (const paragraph of paragraphs) expect(snapshot.toString('utf8')).toContain(paragraph);
    expect(snapshot.toString('utf8'), 'INT-14: predaja čita potvrđeni V1, ne lokalni V2').not.toContain(UNCONFIRMED_V2);

    // STUD-6 puts checks and the declaration in one dialog. Nothing blocks the work itself, but
    // submission still requires the server's confirmation, and the verdict names that blocker (M5-20).
    const declaration = page.getByRole('dialog', { name: 'Predaj rad', exact: true });
    await expect(declaration.getByText('Potvrda izjave (blokira predaju).', { exact: true })).toBeVisible();
    await expect(declaration.getByText(/^Ništa ne blokira predaju\./)).toHaveCount(0);
    await expect(declaration.getByRole('region', { name: 'Izjava o ljudskoj pomoći' })).toBeVisible();
    const send = declaration.getByRole('button', { name: 'Potvrdi predaju', exact: true });
    await expect(send).toHaveAttribute('aria-disabled', 'true');
    // PIL-K-IZJAVA: the declaration is filled and saved on the server before it can be confirmed.
    await declaration.getByRole('button', { name: 'Spremi izjavu' }).click();
    await expect(declaration.getByText('Izjava o pomoći je spremljena na poslužitelju.')).toBeVisible();
    const confirmBox = declaration.getByRole('checkbox', { name: 'Potvrđujem izjavu' });
    await expect(confirmBox).toBeEnabled();
    // Checked only once the server holds the confirmation (no optimistic tick).
    await confirmBox.click();
    await expect(confirmBox).toBeChecked();
    await expect(declaration.getByText(/^Ništa ne blokira predaju\./)).toBeVisible();
    await expect(send).toBeEnabled();
    await expect(send).not.toHaveAttribute('aria-disabled', 'true');
    await send.click();
    await expect(page.getByRole('dialog', { name: 'Predati rad?', exact: true })).toBeVisible();
    return body;
  });

  const receipt = await test.step('Predaja spremljene revizije i provjera Ed25519 potpisa potvrde', async () => {
    const dialog = page.getByRole('dialog', { name: 'Predati rad?', exact: true });
    // INT-16: with the newer local version (V2) the app must name it first; the test keeps the confirmed V<n>.
    const keepConfirmed = page.getByRole('button', { name: `Predaj potvrđenu verziju V${revision}`, exact: true });
    const [submitted] = await Promise.all([
      page.waitForResponse((response) => isPost(response, `${webOrigin}/api/v1/submission/v4`)),
      (async () => {
        await dialog.getByRole('button', { name: 'Predaj rad', exact: true }).click();
        await expect(keepConfirmed).toBeVisible();
        await keepConfirmed.click();
      })(),
    ]);
    await expectHttp200(submitted, 'Predaja rada');
    expect(submitted.request().postDataJSON()).toEqual({ documentId: work.documentId, revision });
    const body = await submitted.json();
    expect(body).toMatchObject({
      status: 'submitted',
      receipt: {
        payload: {
          receiptSchema: RECEIPT_SCHEMA,
          assignmentId,
          documentId: work.documentId,
          revision,
          artifactSha256: savedWork.documentHash,
          evidenceHeadSegmentHash: savedWork.headSegmentHash,
        },
        signature: { algorithm: 'Ed25519', signatureEncoding: 'raw' },
      },
    });
    const { payload, payloadDigestSha256, signature } = body.receipt;
    expect(payload.artifactSha256).toMatch(SHA256_HEX);
    const digest = createHash('sha256').update(canonicalizeJcs(payload)).digest();
    expect(payloadDigestSha256).toBe(digest.toString('hex'));
    const key = (work.receiptKeys as ReceiptKey[]).find((entry) => entry.keyId === signature.keyId
      && entry.keyVersion === signature.keyVersion && entry.evidenceDomainId === payload.evidenceDomainId);
    if (!key) throw new Error('Poslužitelj nije vratio javni ključ potpisa za ovu domenu evidencije.');
    const publicKey = createPublicKey({ key: Buffer.from(key.keyBase64Url, 'base64url'), format: 'der', type: 'spki' });
    const signed = Buffer.concat([Buffer.from(`${RECEIPT_SCHEMA}\n`), digest]);
    expect(verify(null, signed, publicKey, Buffer.from(signature.signatureBase64Url, 'base64url'))).toBe(true);
    return body.receipt;
  });

  await test.step('Potvrda predaje ne prikazuje otisak, ali ga nudi za kopiranje, i nakon osvježavanja', async () => {
    await expect(page).toHaveURL((url) => url.pathname === `${submissionPath}/potvrda`);
    // S-08 K1, K2 (Ductus#2059): the SHA-256 string is no longer shown, in groups or whole; the note and the
    // button stay, and the button hands over the receipt's own fingerprint as 64 characters without spaces.
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: webOrigin });
    const sha = receipt.payload.artifactSha256;
    const grouped = sha.match(/.{4}/g).join(' ');
    const copy = page.getByRole('button', { name: 'Otisak u međuspremnik' });
    const note = page.getByText('Niz znakova izračunan iz točnog predanog teksta.', { exact: false });
    const hidden = async (when: string) => {
      await expect(page.getByRole('heading', { name: /^Predano / }), when).toBeVisible();
      await expect(copy, `Gumb za kopiranje: ${when}`).toBeVisible();
      await expect(note, `Napomena o otisku: ${when}`).toBeVisible();
      await expect(page.getByText(grouped, { exact: true }), `Otisak u skupinama: ${when}`).toHaveCount(0);
      await expect(page.getByText(sha, { exact: true }), `Otisak u cijelosti: ${when}`).toHaveCount(0);
      await copy.click();
      expect(await page.evaluate(() => navigator.clipboard.readText()), `Kopirani otisak: ${when}`).toBe(sha);
    };
    await hidden('nakon predaje');
    await page.reload();
    await hidden('nakon osvježavanja');
  });

  await test.step('Ponovno otvaranje rada dopušta samo čitanje', async () => {
    await page.goto(workPath);
    await expect(page).toHaveURL(workPath);
    // ED-PREDANO-STUDENT-WEB: a work made and submitted in this run opens on the submitted work's own screen, with its text.
    const paper = page.locator('[data-predani-rad] #material');
    for (const paragraph of paragraphs) await expect(paper.locator('[data-p]').filter({ hasText: paragraph })).toBeVisible({ timeout: 30_000 });
    await expect(paper).not.toContainText(UNCONFIRMED_V2);
    const rail = page.getByRole('complementary', { name: 'Pregled predanog rada' });
    await expect(rail.getByRole('heading', { name: 'Rad je predan', exact: true })).toBeVisible();
    await expect(rail.getByText('Zaključano', { exact: true })).toBeVisible();
    await expect(statusBar, 'Editor se ne otvara').toHaveCount(0);
    await page.locator('#mast').getByRole('button', { name: 'O predaji' }).click();
    await paper.getByRole('button', { name: 'Povlačenje, prilozi, ocjena i upute' }).click();
    const beside = page.getByRole('dialog', { name: 'Uz predaju' });
    await expect(beside.getByRole('status').filter({ hasText: 'Tekst je zaključan.' }).getByRole('link', { name: 'Otvori potvrdu o predaji' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(editor.and(page.locator('[contenteditable="true"], [contenteditable="plaintext-only"]'))).toHaveCount(0);

    const stored = await page.request.get(`/api/v1/student/assignments/${assignmentId}/submission`);
    await expect(stored).toBeOK();
    expect(await stored.json()).toEqual({ state: 'potvrdeno', receipt });
  });

  await test.step('INT-14: nakon predaje poslužitelj i dalje ima samo V1', async () => {
    await page.unroute(`${webOrigin}/api/v1/evidence/commit`);
    for (const route of heldCommits.splice(0)) await route.abort().catch(() => undefined);
    const opened = await page.request.post('/api/v1/evidence/open', {
      headers: { origin: webOrigin, 'content-type': 'application/json', 'ductus-protocol': '1' },
      data: { assignmentId },
    });
    await expect(opened).toBeOK();
    const body = await opened.json();
    expect(body).toMatchObject({ submitted: true, currentRevision: revision, documentHash: savedWork.documentHash });
    expect(Buffer.from(body.document, 'base64').toString('utf8')).not.toContain(UNCONFIRMED_V2);
  });
});
