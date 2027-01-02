import { expect, test } from '@playwright/test';

import { appendParagraph, BLOCKED, chipOf, COMMIT_URL, editorOf, LONG_MS, LOCAL, openWork, recordChip, seedAssignmentId, SYNCED, textOnServer, unique } from './mreza-pomocnici';
import { app } from './stog';
import { describePageOnFailure, signInDemoStudent } from './student';

// E2E-MREZA-KAOS (e2e-mreza-kaos): unstable network over the real v4 editor and the real server,
// through the Preloader's edge. Gaps only; already covered elsewhere and not repeated here:
//   e2e/otpornost (dev editor, in-memory API): offline while typing, retry, mobile width.
//   editor-val1 (WEB-14): offline with a clean return, second tab blocked, write then reload.
//   dvije-kartice-odjava (INT-20): sign-out in tab A reaches tab B.
// New here: a request that is lost after sending and before the answer, a slow and broken
// connection, a second tab that tries to write, and a return after a long time offline.
// Claim in each: nothing is lost, nothing is doubled, and the chip never says
// „Spremljeno na poslužitelju" without a confirmation the page has verified.

describePageOnFailure();

// Check all paragraphs in the same revision. Opening a separate browser for each line
// could pass even if the server never held all of them at the same time.
function expectOnceInOrder(body: string, lines: readonly string[]) {
  const positions = lines.map((text) => {
    expect(body.split(text).length - 1, text).toBe(1);
    return body.indexOf(text);
  });
  expect(positions, 'redoslijed odlomaka').toEqual([...positions].sort((a, b) => a - b));
}

test.describe('nestabilna mreža nad pravim editorom i poslužiteljem (E2E-MREZA-KAOS)', () => {
  let assignmentId: string;

  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage();
    await signInDemoStudent(page);
    assignmentId = await seedAssignmentId(page);
    await page.close();
  });

  test.beforeEach(async ({ page }) => {
    await signInDemoStudent(page);
  });

  test('veza pada nakon slanja, a prije odgovora: ništa se ne gubi, ništa se ne udvostručuje', async ({ browser, page }) => {
    const seen = await recordChip(page);
    await openWork(page, assignmentId);
    const text = unique('Ogledni odlomak, odgovor se izgubio');
    let delivered = 0;
    let dropAnswers = true;
    await page.route(COMMIT_URL, async (route) => {
      if (!dropAnswers) return route.continue();
      // The server gets the request and answers; the answer never reaches the page.
      await route.fetch();
      delivered += 1;
      await route.abort('connectionreset');
    });
    await appendParagraph(page, text);
    await expect.poll(() => delivered, { message: 'poslužitelj je primio zahtjev', timeout: LONG_MS }).toBeGreaterThan(0);
    // Without an answer the page cannot know the text is on the server.
    await expect(chipOf(page)).not.toHaveText(SYNCED);
    expect(await seen()).not.toContain(SYNCED);
    await expect(editorOf(page)).toContainText(text);

    dropAnswers = false;
    await expect(chipOf(page)).toHaveText(SYNCED, { timeout: LONG_MS });
    await page.reload();
    // The empty read-only shell precedes opening the journal, even after a confirmed save.
    await expect(editorOf(page)).toHaveAttribute('aria-readonly', 'false', { timeout: 30_000 });
    await expect(editorOf(page)).toContainText(text);
    expectOnceInOrder((await editorOf(page).textContent()) ?? '', [text]);
    // The same text was sent more than once; the server holds it once.
    expectOnceInOrder(await textOnServer(browser, assignmentId), [text]);
  });

  test('sporo i isprekidano spajanje: svaki drugi zahtjev pada, tekst stigne jednom', async ({ browser, page }) => {
    const seen = await recordChip(page);
    await openWork(page, assignmentId);
    let attempts = 0;
    let flaky = true;
    let release = false;
    await page.route(COMMIT_URL, async (route) => {
      if (!flaky) return route.continue();
      attempts += 1;
      const mine = attempts;
      await new Promise((done) => setTimeout(done, 1_500));
      if (mine % 2 === 1) return route.abort('connectionreset');
      // The first answer is held until the test has checked that nothing has been answered yet.
      await expect.poll(() => release, { timeout: LONG_MS }).toBe(true);
      return route.continue();
    });
    const lines = [unique('Ogledni odlomak A'), unique('Ogledni odlomak B'), unique('Ogledni odlomak C')];
    for (const text of lines) await appendParagraph(page, text);
    await expect.poll(() => attempts, { timeout: LONG_MS }).toBeGreaterThan(1);
    // While the answers fail or are late the chip is never the claim of the server.
    expect(await seen(), 'SYNCED samo uz primljen odgovor').not.toContain(SYNCED);
    await expect(chipOf(page)).not.toHaveText(SYNCED);
    release = true;
    flaky = false;
    await expect(chipOf(page)).toHaveText(SYNCED, { timeout: LONG_MS });
    expectOnceInOrder(await textOnServer(browser, assignmentId), lines);
  });

  test('dvije kartice istog rada: druga ne može pisati, prva zadržava svoj tekst jednom', async ({ browser, page, context }) => {
    await openWork(page, assignmentId);
    const mine = unique('Ogledni odlomak prve kartice');
    await appendParagraph(page, mine);
    await expect(chipOf(page)).toHaveText(SYNCED, { timeout: LONG_MS });

    const second = await context.newPage();
    await second.goto(app(`/student/radni-prostor/${assignmentId}`));
    await expect(chipOf(second)).toHaveText(BLOCKED, { timeout: 20_000 });
    const editor = editorOf(second);
    await expect(editor).toHaveAttribute('aria-readonly', 'true');
    // An attempt to write in the blocked tab changes nothing, locally or on the server.
    const attempt = unique('Pokušaj pisanja u drugoj kartici');
    await editor.click({ force: true });
    await second.keyboard.insertText(attempt);
    await expect(editor).not.toContainText(attempt);
    await expect(chipOf(second)).toHaveText(BLOCKED);
    await expect(chipOf(page)).toHaveText(SYNCED);
    const confirmed = await textOnServer(browser, assignmentId);
    expect(confirmed).not.toContain(attempt);
    expectOnceInOrder(confirmed, [mine]);

    // After the first tab lets go of the work, the second takes it and sees the first one's text.
    await page.close();
    await second.reload();
    await expect(editorOf(second)).toHaveAttribute('aria-readonly', 'false', { timeout: 30_000 });
    await expect(editorOf(second)).toContainText(mine);
    const next = unique('Ogledni odlomak druge kartice');
    await appendParagraph(second, next);
    await expect(chipOf(second)).toHaveText(SYNCED, { timeout: LONG_MS });
    expectOnceInOrder(await textOnServer(browser, assignmentId), [mine, next]);
  });

  test('povratak nakon duljeg rada izvan mreže: svi odlomci stignu jednom, redoslijed ostaje', async ({ browser, page, context }) => {
    const seen = await recordChip(page);
    await openWork(page, assignmentId);
    await context.setOffline(true);
    const lines = Array.from({ length: 6 }, (_, i) => unique(`Ogledni odlomak izvan mreže ${i + 1}`));
    for (const text of lines) {
      await appendParagraph(page, text);
      // A longer stay offline: a pause between the paragraphs, as a student on a train.
      await page.waitForTimeout(1_000);
    }
    await expect(chipOf(page)).not.toHaveText(SYNCED);
    expect(await seen()).not.toContain(SYNCED);

    await context.setOffline(false);
    await expect(chipOf(page)).toHaveText(SYNCED, { timeout: 60_000 });
    // The device, too, holds all of it after a reload (the journal), and the server in a fresh context.
    await page.reload();
    await expect(editorOf(page)).toHaveAttribute('aria-readonly', 'false', { timeout: 30_000 });
    await expect(chipOf(page)).toHaveText(LOCAL);
    expectOnceInOrder((await editorOf(page).textContent()) ?? '', lines);
    expectOnceInOrder(await textOnServer(browser, assignmentId), lines);
  });
});
