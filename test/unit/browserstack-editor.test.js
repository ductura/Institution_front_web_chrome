import test from 'node:test';
import assert from 'node:assert/strict';
import { checkEditor } from '../../scripts/ci/browserstack-editor.mjs';

function device(failure) {
  let phase;
  const events = [];
  return {
    events,
    stage(label) { phase = label; },
    async execute(script) {
      if (script.startsWith('return document.activeElement ===')) return true;
      if (phase === failure && script.includes('keyboard hit test')) return 'keyboard hit test';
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
    'source', 'insert', 'LANDSCAPE', true, 'editor-landscape', false, 'PORTRAIT', 'editor-return']);
});

for (const label of ['verify style h2', 'verify style p', 'show source option', 'confirm source selection', 'insert citation', 'return to writing',
  'landscape keyboard', 'dismiss keyboard', 'restore navigation']) {
  test('editor fails if the device does not confirm ' + label, async () => {
    await assert.rejects(checkEditor(device(label)), { message: label });
  });
}
