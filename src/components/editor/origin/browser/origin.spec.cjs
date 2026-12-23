const { test, expect } = require('@playwright/test');

// WEB-PODRIJETLO-UNOSA (DAN-1624): the kind of origin of each allowed way of input, with real trusted Chromium
// input (CDP Input.imeSetComposition and Input.insertText, as an IME and dictation send them). Invented text only.

const fixture = '/__fixture/origin';
const origin = (page) => page.evaluate(() => window.__origin());

test.beforeEach(async ({ page }) => {
  await page.route((url) => url.pathname === fixture, (route) => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><html lang="hr"><meta charset="utf-8"><title>Ogledni list</title><div id="root"></div>
      <script type="module" src="/src/components/editor/origin/browser/fixture.spec.tsx"></script></html>`,
  }));
});

const open = async (page) => {
  await page.goto(fixture);
  await page.getByRole('textbox', { name: 'Tekst rada' }).click();
  return page.context().newCDPSession(page);
};

/** An IME composition in steps, committed with `commit` (the last step's text when omitted). */
const compose = async (cdp, steps, commit = steps[steps.length - 1]) => {
  for (const text of steps) await cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
  await cdp.send('Input.insertText', { text: commit });
};

test('keys typed on the keyboard are typed', async ({ page }) => {
  await open(page);
  await page.keyboard.type('Rad o gradu', { delay: 40 });
  await expect.poll(() => origin(page)).toEqual({ text: 'Rad o gradu', runs: [['Rad o gradu', 'typed']] });
});

test('a multi-step IME composition is typed once completed and its committed text is kept exactly', async ({ page }) => {
  const cdp = await open(page);
  await page.keyboard.type('Ab ');
  await compose(cdp, ['k', 'ka', 'かん', 'かんじ', '漢字']);
  await page.keyboard.type(' cd');
  await expect.poll(() => origin(page)).toEqual({ text: 'Ab 漢字 cd', runs: [['Ab 漢字 cd', 'typed']] });
});

test('a composition committed with other text than its last step is typed as committed', async ({ page }) => {
  const cdp = await open(page);
  await compose(cdp, ['ni', 'nihon'], '日本');
  await expect.poll(() => origin(page)).toEqual({ text: '日本', runs: [['日本', 'typed']] });
});

test('dictation without a key stays unknown_input, a neutral mark, and its text is kept whole', async ({ page }) => {
  const cdp = await open(page);
  await page.keyboard.type('Uvod ');
  await cdp.send('Input.insertText', { text: 'izmisljeni diktat' });
  await expect.poll(() => origin(page)).toEqual({ text: 'Uvod izmisljeni diktat', runs: [['Uvod ', 'typed'], ['izmisljeni diktat', 'unknown_input']] });
});

test('after a completed composition, dictation is not typed', async ({ page }) => {
  const cdp = await open(page);
  await compose(cdp, ['ka', 'かな']);
  await cdp.send('Input.insertText', { text: ' diktat' });
  await expect.poll(() => origin(page)).toEqual({ text: 'かな diktat', runs: [['かな', 'typed'], [' diktat', 'unknown_input']] });
});

test("a page script's composition and insert are never typed", async ({ page }) => {
  await open(page);
  await page.keyboard.type('Ab');
  await page.evaluate(() => window.__programInsert(' umetnuto'));
  await expect.poll(() => origin(page)).toEqual({ text: 'Ab umetnuto', runs: [['Ab', 'typed'], [' umetnuto', 'unknown_input']] });
});

/** Character keys sent as trusted key events, each pressed at `start + i * gap` ms and released `hold` ms later. */
const keysAt = async (cdp, text, gap, hold) => {
  const start = Date.now() / 1000;
  for (const [i, key] of [...text].entries()) {
    const at = start + (i * gap) / 1000;
    const code = key === ' ' ? 'Space' : `Key${key.toUpperCase()}`;
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, text: key, timestamp: at });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, timestamp: at + hold / 1000 });
  }
};

test('ED-NEMOGUC-UNOS-WEB: keys at an ordinary pace are typed', async ({ page }) => {
  const cdp = await open(page);
  await keysAt(cdp, 'ogledna recenica za probu', 150, 80);
  await expect.poll(() => origin(page)).toEqual({ text: 'ogledna recenica za probu', runs: [['ogledna recenica za probu', 'typed']] });
});

test('ED-NEMOGUC-UNOS-WEB: a long run of keys pressed and released at once is not typed', async ({ page }) => {
  const cdp = await open(page);
  await keysAt(cdp, 'ogledna recenica za probu', 1, 0);
  await expect.poll(async () => (await origin(page)).runs.map(([, kind]) => kind)).toEqual(['typed', 'unknown_input']);
});

test('Ctrl+Z and Ctrl+Y bring removed text back with the kinds it had, and redo the kinds of what replaced it', async ({ page }) => {
  const cdp = await open(page);
  await page.keyboard.type('Uvod ');
  await cdp.send('Input.insertText', { text: 'izmisljeni diktat' });
  const whole = { text: 'Uvod izmisljeni diktat', runs: [['Uvod ', 'typed'], ['izmisljeni diktat', 'unknown_input']] };
  await expect.poll(() => origin(page)).toEqual(whole);
  // The history starts a new event only after a pause of half a second.
  await page.waitForTimeout(600);
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Novo');
  await expect.poll(async () => (await origin(page)).text).toBe('Novo');
  const over = await origin(page);
  for (let i = 0; i < 6 && (await origin(page)).text !== whole.text; i += 1) await page.keyboard.press('Control+z');
  await expect.poll(() => origin(page)).toEqual(whole);
  for (let i = 0; i < 6 && (await origin(page)).text !== over.text; i += 1) await page.keyboard.press('Control+y');
  await expect.poll(() => origin(page)).toEqual(over);
});
