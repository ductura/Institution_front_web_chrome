const path = require('node:path');
const AxeBuilder = require('@axe-core/playwright').default;
const { test, expect } = require('@playwright/test');

// ARH-E6: the teacher's direct edits over the real port in Chromium. The routes below behave as the server's do:
// they keep each sent edit, do not check the setting on a send and take no key for a repeated one. Invented text only.
// DIRECT_EDIT_SHOTS=<folder> also writes the screenshots.

const fixture = '/__fixture/direct-edit';
const hash = 'a'.repeat(64);
const id = (n) => `33333333-3333-4333-8333-${String(n).padStart(12, '0')}`;
const anchor = { nodeId: '11111111-1111-4111-8111-111111111111', quote: 'ogledni dio', prefix: 'Ovo je ', suffix: ' teksta.', startHint: 7, endHint: 18 };
const row = (n, text, state = 'pending') => ({
  suggestionId: id(n), anchor, text, state, isOwn: true, baseHash: hash,
  createdWindow: '2026-12-22T10:00:00.000Z', decidedWindow: state === 'pending' ? null : '2026-12-22T11:00:00.000Z',
});

async function open(page, { mode = 'direct', rows = [], send = 'ok' } = {}) {
  const server = { mode, rows: [...rows], send, posts: [], other: [] };
  await page.route((url) => url.pathname === fixture, (route) => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><html lang="hr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Izravne izmjene</title>
      <div id="root"></div><script type="module" src="/packages/app/src/host/teacher/direct-edit/browser/fixture.spec.tsx"></script></html>`,
  }));
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith('/direct-edit') && route.request().method() === 'GET')
      return route.fulfill({ json: { mode: server.mode, changedAt: '2026-12-22T09:00:00.000Z', record: [] } });
    if (pathname.endsWith('/suggestions/list')) return route.fulfill({ json: { suggestions: server.rows } });
    if (pathname.endsWith('/suggestions')) {
      const body = route.request().postDataJSON();
      server.posts.push(body);
      if (server.send === 'conflict') return route.fulfill({ status: 409, json: { error: 'conflict' } });
      if (server.send === 'lost') return route.abort('connectionreset');
      const added = row(100 + server.posts.length, body.text);
      server.rows.push(added);
      if (server.send === 'cut-after') return route.abort('connectionreset');
      return route.fulfill({ json: { suggestionId: added.suggestionId, baseHash: hash } });
    }
    server.other.push(pathname);
    return route.fulfill({ status: 404, json: { error: 'not_found' } });
  });
  await page.goto(fixture);
  await expect(page.getByRole('region', { name: 'Izravne izmjene' })).toBeVisible();
  return server;
}

const field = (page) => page.getByRole('textbox', { name: 'Vaša izmjena teksta' });
const send = (page) => page.getByRole('button', { name: 'Pošalji izmjenu' });

async function sound(page) {
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  for (const box of await page.getByRole('button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect().toJSON()))) {
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  }
}

const states = {
  slanje: async (page) => {
    await open(page, { rows: [row(1, 'raniji prijedlog', 'accepted'), row(2, 'odbijeni prijedlog', 'rejected')] });
    await field(page).fill('novi dio');
    await send(page).click();
    await expect(page.getByText('Izmjena je poslana i čeka primjenu.')).toBeVisible();
    await expect(page.getByText('Poslano, čeka primjenu')).toBeVisible();
  },
  uredivanje: async (page) => { await open(page); await field(page).fill('novi dio'); },
  sukob: async (page) => {
    await open(page, { send: 'conflict' });
    await field(page).fill('novi dio');
    await send(page).click();
    await expect(page.getByText(/Označeni dio teksta u međuvremenu je promijenjen/)).toBeVisible();
    await expect(field(page)).toHaveValue('novi dio');
  },
  nepoznato: async (page) => {
    await open(page, { send: 'lost' });
    await field(page).fill('novi dio');
    await send(page).click();
    await expect(page.getByText(/Nije poznato je li izmjena poslana/)).toBeVisible();
  },
  zakljucano: async (page) => {
    await open(page, { mode: 'suggestions', rows: [row(1, 'novi dio')] });
    await expect(page.getByText('Poslano, čeka odluku studenta')).toBeVisible();
    await expect(field(page)).toHaveCount(0);
  },
};

test.describe('at each width', () => {
  test.use({ deviceScaleFactor: 2 });
  for (const width of [1440, 1250, 1050, 400]) {
    for (const [name, reach] of Object.entries(states)) {
      test(`${name} at ${width} px: no axe finding, no sideways scroll, 44 px targets`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await reach(page);
        await sound(page);
        if (process.env.DIRECT_EDIT_SHOTS)
          await page.screenshot({ path: path.join(process.env.DIRECT_EDIT_SHOTS, `${name}-${width}.png`), fullPage: true });
      });
    }
  }
});

test('the edit is one suggestion on the marked quote and nothing else is written', async ({ page }) => {
  const server = await open(page);
  await field(page).fill('novi dio');
  await send(page).dblclick();
  await expect(page.getByText('Izmjena je poslana i čeka primjenu.')).toBeVisible();
  expect(server.posts).toEqual([{ documentId: '22222222-2222-4222-8222-222222222222', anchor, text: 'novi dio' }]);
  expect(server.other).toEqual([]);
});

test('a connection cut after the server took the edit ends as sent, with one request', async ({ page }) => {
  const server = await open(page, { send: 'cut-after' });
  await field(page).fill('novi dio');
  await send(page).click();
  await expect(page.getByText('Izmjena je poslana i čeka primjenu.')).toBeVisible();
  expect(server.posts).toHaveLength(1);
});

test('a lost edit is sent again only after the list was checked, by keyboard, and its text is kept', async ({ page }) => {
  const server = await open(page, { send: 'lost' });
  await field(page).fill('novi dio');
  await send(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Nije poznato je li izmjena poslana/)).toBeFocused();
  await expect(send(page)).toHaveCount(0);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Provjeri ponovno' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Izmjene nema na popisu prijedloga/)).toBeVisible();
  await expect(field(page)).toHaveValue('novi dio');
  expect(server.posts).toHaveLength(1);
  server.send = 'ok';
  await send(page).click();
  await expect(page.getByText('Izmjena je poslana i čeka primjenu.')).toBeVisible();
  expect(server.posts).toHaveLength(2);
  expect(server.rows).toHaveLength(1);
});

test('a revocation while the teacher types locks the field, sends nothing and keeps the text', async ({ page }) => {
  const server = await open(page);
  await field(page).fill('novi dio');
  server.mode = 'suggestions';
  await send(page).click();
  await expect(page.getByText(/Student je opozvao dopuštenje/)).toHaveCount(1);
  await expect(field(page)).toHaveValue('novi dio');
  await expect(field(page)).not.toBeEditable();
  expect(server.posts).toEqual([]);
});
