const { test, expect } = require('@playwright/test');

// WEB-PODRIJETLO-UNOSA (DAN-1624): the kind of origin of each allowed way of input, with real trusted Chromium
// input (CDP Input.imeSetComposition and Input.insertText, as an IME and dictation send them). Invented text only.

const fixture = '/__fixture/origin';
const origin = (page) => page.evaluate(() => window.__origin());

test.beforeEach(async ({ page }) => {
  await page.route((url) => url.pathname === fixture, (route) => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><html lang="hr"><meta charset="utf-8"><title>Izmišljeni list</title><div id="root"></div>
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
  await page.keyboard.type('Rad o gradu');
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
