const { createHash, generateKeyPairSync, sign } = require('node:crypto');
const { test, expect } = require('@playwright/test');

// IP-5 (Ductus#2083): what the journal's unit tests prove over an imitation of IndexedDB, here over Chromium's own: a tab
// that is gone at once, a reload while an answer is awaited, two tabs of one writer, two writers, and a database made by
// the app before the new tables. Everything is invented; the server's record is kept and its receipts signed here.

// The one accepted receipt of the golden vectors gives the fields a receipt has; its ids are invented too.
const { payload: BASE } = require('../../../../packages/editor-core/src/document/forensics/golden-vectors/evidence-v2.json').receiptV2.accepted[0];
const { documentId, evidenceDomainId } = BASE;
const sha256 = (bytes) => createHash('sha256').update(bytes).digest();
const sorted = (value) => JSON.stringify(Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))));

/** One work on one server. `next` holds how its next answers go: 'lost' is kept and unanswered, 'gone' never arrived. */
function server() {
  const pair = generateKeyPairSync('ed25519');
  const key = {
    algorithm: 'Ed25519', keyId: 'kljuc-izmisljeni', keyVersion: '1', encoding: 'spki-der', evidenceDomainId, purpose: 'receipt',
    keyBase64Url: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64url'), validFrom: '2026-01-01T00:00:00.000Z', validTo: null, revokedAt: null,
  };
  const work = { stored: [], calls: [], next: [], submitted: false };
  const known = new Map();
  const receipt = (clientTransactionId, revision, segmentHash) => {
    const payload = { ...BASE, clientTransactionId, revision, segmentHash };
    const digest = sha256(sorted(payload));
    return { payload, payloadDigestSha256: digest.toString('hex'), signature: {
      algorithm: 'Ed25519', keyId: key.keyId, keyVersion: '1', signatureEncoding: 'raw',
      signatureBase64Url: sign(null, Buffer.concat([Buffer.from('ductus-evidence-receipt-v2\n'), digest]), pair.privateKey).toString('base64url'),
    } };
  };
  const commit = (body) => {
    work.calls.push(body);
    const hash = sha256(Buffer.from(body.segments[0], 'base64')).toString('hex');
    const again = known.get(body.clientTransactionId);
    if (again === undefined) {
      if (body.baseRevision !== work.stored.length) return { status: 409, json: { status: 'stale_base', currentRevision: work.stored.length, documentHash: 'd'.repeat(64), headSegmentHash: work.stored.at(-1).hash, lastSequenceTo: 0 } };
      work.stored.push({ revision: work.stored.length + 1, segment: body.segments[0], hash });
      known.set(body.clientTransactionId, work.stored.length);
    }
    const revision = known.get(body.clientTransactionId);
    return { status: 200, json: { status: again === undefined ? 'committed' : 'duplicate', revision, receipt: { status: 'signed', signedReceipt: receipt(body.clientTransactionId, revision, hash) } } };
  };
  work.serve = async (context) => {
    await context.route((url) => url.pathname === '/__fixture/collab', (route) => route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html lang="hr"><meta charset="utf-8"><title>Ogledni list</title><h1>Ogledni rad</h1><div id="root"></div>
        <script type="module" src="/src/components/editor/collab-browser/fixture.spec.tsx"></script></html>`,
    }));
    await context.route('**/__work/state', (route) => route.fulfill({ json: { documentId, evidenceDomainId, key, submitted: work.submitted, stored: work.stored } }));
    await context.route('**/__work/commit', async (route) => {
      const how = work.next.shift();
      if (how === 'gone') return route.abort();
      const answer = commit(route.request().postDataJSON());
      if (how === 'lost') return route.abort();
      if (how instanceof Promise) await how;
      return route.fulfill(answer).catch(() => undefined);
    });
  };
  return work;
}

const sheet = (page) => page.getByRole('textbox', { name: 'Tekst rada' });
const kept = (page) => expect(page.locator('body')).toHaveAttribute('data-kept', 'true');
const state = (page, value) => expect(page.locator('body')).toHaveAttribute('data-state', value);
const send = (page) => page.evaluate(() => window.__send());

/** The processes that draw the pages end at once: no unload, no last write. The browser and its database stay. */
async function kill(page) {
  const cdp = await page.context().browser().newBrowserCDPSession();
  const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
  const gone = page.waitForEvent('crash');
  for (const { type, id } of processInfo) if (type === 'renderer') process.kill(id, 'SIGKILL');
  await gone;
  await cdp.detach();
}

for (const version of [4, 5]) test.describe(`format ${version}`, () => {
  /** @type {ReturnType<typeof server>} */
  let work;
  test.beforeEach(async ({ context }) => { work = server(); await work.serve(context); });

  const open = async (context, writer = 'a', ready = 'true') => {
    const page = await context.newPage();
    await page.goto(`/__fixture/collab?version=${version}&writer=${writer}`);
    await expect(page.locator('body')).toHaveAttribute('data-ready', ready);
    return page;
  };
  /** Typed key by key at the end of the sheet. */
  const type = async (page, text) => {
    await sheet(page).click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type(text);
  };

  test('a tab killed in the middle of the writing loses nothing it had said was on the device', async ({ context }) => {
    const first = await open(context);
    await type(first, 'Vrt i voda');
    await kept(first);
    await kill(first);
    const second = await open(context);
    await expect(sheet(second)).toHaveText('Vrt i voda');
    await send(second);
    await state(second, 'SYNCED');
    expect(work.stored.length).toBeGreaterThan(0);
  });

  test('a reload while the answer is awaited sends the same bytes under the same key, once', async ({ context }) => {
    let answer = () => undefined;
    work.next.push(new Promise((resolve) => { answer = resolve; }));
    const page = await open(context);
    await type(page, 'Čeka odgovor');
    await kept(page);
    void send(page).catch(() => undefined);
    await expect.poll(() => work.calls.length).toBe(1);
    await page.reload();
    answer();
    await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
    await state(page, 'SYNCED');
    await expect(sheet(page)).toHaveText('Čeka odgovor');
    expect(work.calls).toHaveLength(2);
    expect([work.calls[1].clientTransactionId, work.calls[1].segments]).toEqual([work.calls[0].clientTransactionId, work.calls[0].segments]);
    expect(work.stored).toHaveLength(1);
  });

  test('two writers in two journals: both texts stand once on both sheets', async ({ context }) => {
    const [ana, ivo] = [await open(context, 'a'), await open(context, 'b')];
    await type(ana, 'Ana. ');
    await type(ivo, 'Ivo. ');
    await send(ana);
    await state(ana, 'SYNCED');
    await send(ivo);
    await state(ivo, 'SYNCED');
    await ana.evaluate(() => window.__pull());
    await expect(sheet(ana)).toContainText('Ivo. ');
    const text = await sheet(ana).innerText();
    await expect(sheet(ivo)).toHaveText(text.trim());
    expect([text.split('Ana.').length, text.split('Ivo.').length]).toEqual([2, 2]);
  });

  test('two tabs of one writer: the one that lost the race says so, and what the other keeps is whole', async ({ context }) => {
    const [first, second] = [await open(context), await open(context)];
    await type(second, 'Druga kartica');
    await kept(second);
    await type(first, 'x');
    await state(first, 'ERROR');
    await expect(first.locator('body')).toHaveAttribute('data-failure', 'stale');
    await second.close();
    const third = await open(context);
    await expect(sheet(third)).toHaveText('Druga kartica');
  });

  test('a database of the app before the new tables is taken over with the tab still open, and nothing is lost', async ({ context }) => {
    const before = await context.newPage();
    await before.goto(`/__fixture/collab?version=${version}&writer=a&old`);
    await state(before, 'LOCAL_DURABLE');
    const page = await open(context);
    const made = await page.evaluate(async () => (await indexedDB.databases()).map(({ version: at }) => at));
    expect(made).toEqual([70]);
    await type(page, 'Nakon nadogradnje');
    await kept(page);
    await page.reload();
    await expect(sheet(page)).toHaveText('Nakon nadogradnje');
  });
});
