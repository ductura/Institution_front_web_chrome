import test from 'node:test';
import assert from 'node:assert/strict';
import { checkReplay, preparePage } from '../../scripts/ci/browserstack-replay.mjs';

function device(fault) {
  const state = { ready: true, session: 1, n: 1, playing: false };
  const labels = [];
  return {
    labels,
    async execute(script) {
      if (script.includes("canvas.width")) return fault !== 'image';
      if (script.includes("sheet.querySelector")) return fault !== 'rich';
      if (script.includes("range.max")) return fault !== 'history';
      if (script.includes("data-written")) return fault !== 'details';
      if (script.includes("scrollIntoView")) return true;
      if (state.playing || (fault === 'drift' && state.n > 10)) state.n++;
      return { ...state };
    },
    async until(probe) {
      const match = await probe();
      if (!match) throw new Error('Unmet device condition');
      return match;
    },
    async tap() { state.playing = !state.playing; },
    async choose(selector, number) {
      assert.match(selector, /Prijeđi na sesiju/);
      if (fault === 'stuck') return;
      state.session = number;
      state.n = number === 1 ? 1 : number * 5;
    },
    async rotate() { if (fault === 'rotation') state.n = 1; },
    async snapshot(label) { labels.push(label); },
  };
}

test('the device must select both sessions, pause twice and preserve position on rotation', async () => {
  const phone = device();
  await checkReplay(phone);
  assert.deepEqual(phone.labels, ['session-1', 'session-2', 'pause', 'resume-pause',
    'session-landscape', 'session-portrait', 'rich-document', 'session-return', 'sentence-history', 'session-details']);
});
for (const fault of ['stuck', 'drift', 'rotation', 'image', 'rich', 'history', 'details']) {
  test('detects ' + fault, async () => {
    await assert.rejects(checkReplay(device(fault)), /Unmet device condition|Playback moved while paused/);
  });
}

test('requires a clean HTTPS context with Web Crypto before transferring the bundle', async () => {
  await assert.rejects(preparePage(async () => false), /secure test context/);
  await preparePage(async script => {
    assert.match(script, /window\.crypto/);
    assert.match(script, /https:\/\/example\.com/);
    assert.match(script, /replaceChildren/);
    assert.match(script, /default-src 'none'/);
    assert.doesNotMatch(script, /about:blank|STAGING_URL/);
    return true;
  });
});
