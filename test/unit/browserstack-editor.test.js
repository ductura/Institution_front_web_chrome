import test from 'node:test';
import assert from 'node:assert/strict';
import { checkEditor, keyboardGeometry, resumeSafariWriting } from '../../scripts/ci/browserstack-editor.mjs';

function device(failure) {
  let phase;
  const events = [];
  return {
    events,
    stage(label) { phase = label; },
    async execute(script, selector) {
      if (phase === 'close citation form') {
        assert.equal(selector, 'form button[type="submit"], form section[aria-label="Izvori za navod"]');
      }
      if (script.startsWith('return document.activeElement ===')) return true;
      if (phase === failure && script.includes('button.contains(hit)')) return 'keyboard hit test';
      return phase !== failure;
    },
    async until(check) { if (!await check()) throw Error(phase); },
    async type(_, text) { events.push(text); },
    async choose(_, label) { events.push(label); },
    async keyboardVisible(shown) { events.push(shown); },
    async tap(_, action) { if (action) events.push(action); },
    async rotate(orientation) { events.push(orientation); },
    async snapshot(label) { events.push(label); },
  };
}

test('editor checks the device keyboard, style, citation and a complete rotation', async () => {
  const phone = device();
  await checkEditor(phone);
  assert.deepEqual(phone.events, ['72941386', true, 'editor-portrait', 'Poglavlje', 'Tekst',
    'source', 'insert', 'resume', true, 'LANDSCAPE', true, 'editor-landscape', false, 'PORTRAIT', 'editor-return']);
});

for (const phase of ['after citation', 'after rotation']) {
  test('a missing keyboard ' + phase + ' cannot pass as a focused editor', async () => {
    const phone = device();
    phone.keyboardVisible = async (shown, step) => {
      if (step === phase && shown) throw Error(step);
    };
    await assert.rejects(checkEditor(phone), { message: phase });
    assert.equal(phone.events.includes('LANDSCAPE'), phase === 'after rotation');
    assert.ok(!phone.events.includes('editor-landscape'));
  });
}

for (const label of ['verify style h2', 'verify style p', 'show source option', 'source search size',
  'confirm source selection', 'citation page size', 'insert citation', 'close citation form', 'return to writing',
  'landscape keyboard', 'dismiss keyboard', 'restore navigation']) {
  test('editor fails if the device does not confirm ' + label, async () => {
    await assert.rejects(checkEditor(device(label)), { message: label });
  });
}

test('the button must fit the visible client rectangle and receive the hit', () => {
  const ios = {
    box: { left: 739, right: 783, top: 92, bottom: 136, width: 44, height: 44 },
    origin: { top: -183, left: 0 },
    view: { pageTop: 183, pageLeft: 0, height: 168, width: 844, scale: 1 },
    frameTop: -183, innerHeight: 210, hit: true,
  };
  assert.equal(keyboardGeometry(ios), true);
  assert.equal(keyboardGeometry({ ...ios, hit: false }), 'keyboard hit test');
  assert.equal(keyboardGeometry({ ...ios, box: { ...ios.box, height: 43 } }), 'keyboard target size');
  const layout = { ...ios, origin: { top: -50, left: 0 } };
  assert.match(keyboardGeometry(layout), /outside viewport/);
  assert.equal(keyboardGeometry({ ...layout, box: { ...ios.box, top: 133, bottom: 177 } }), true);
  assert.match(keyboardGeometry({ ...ios, box: { ...ios.box, top: 126, bottom: 170 } }), /outside viewport/);
});

async function twoProbes(probe, limit) {
  assert.equal(limit, 5000);
  const target = await probe() || await probe();
  if (!target) throw Error('Timeout');
  return target;
}

for (const target of ['text', 'write']) {
  test('Safari waits for ' + target + ' after the citation sheet disappears and taps once', async () => {
    const clicks = [];
    let attempts = 0;
    const result = await resumeSafariWriting({
      async visible(predicate) {
        if (predicate.includes('StaticText')) attempts++;
        if (attempts === 1) return;
        if (predicate.includes('StaticText') && predicate.includes('72941386') && target === 'text') return 'paragraph';
        if (predicate.includes('Button') && predicate.includes('Piši')) return 'dock';
      },
      async click(id) { clicks.push(id); },
    }, twoProbes);
    assert.equal(result, target);
    assert.deepEqual(clicks, [target === 'text' ? 'paragraph' : 'dock']);
  });
}

test('Safari fails without a native target and never taps the citation by accident', async () => {
  await assert.rejects(resumeSafariWriting({
    async visible() { return undefined; },
    async click() { assert.fail('unexpected tap'); },
  }, twoProbes), { message: 'Timeout' });
});

for (const [focused, keyboard, expected] of [
  [true, true, 'ready'], [true, false, 'text'], [false, true, 'text'], [false, false, 'text'],
]) {
  test('Safari resume with focus=' + focused + ' keyboard=' + keyboard, async () => {
    const clicks = [];
    const result = await resumeSafariWriting({
      async visible(predicate) {
        if (predicate.includes('XCUIElementTypeKeyboard')) return keyboard && 'keyboard';
        if (predicate.includes('StaticText')) return 'paragraph';
      },
      async click(id) { clicks.push(id); },
    }, twoProbes, focused);
    assert.equal(result, expected);
    assert.deepEqual(clicks, expected === 'ready' ? [] : ['paragraph']);
  });
}
