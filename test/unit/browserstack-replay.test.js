import test from 'node:test';
import assert from 'node:assert/strict';
import { checkReplay, observeReplayClose, preparePage, replayTap } from '../../scripts/ci/browserstack-replay.mjs';

function device(fault) {
  const state = { ready: true, session: 1, n: 1, playing: false };
  const labels = [];
  const taps = [];
  let hidden = true;
  const replay = '[data-rp-window]';
  return {
    labels, taps,
    async execute(script, selector) {
      if (script.includes("function observeReplayClose")) return;
      if (script.includes("window.replayCloseProbe")) return selector;
      if (script.includes("querySelector(arguments[0]).hidden")) {
        assert.equal(selector, replay + ' #rp-lanes');
        return hidden;
      }
      if (script.includes("canvas.width")) return fault !== 'image';
      if (script.includes("sheet.querySelector")) return fault !== 'rich';
      if (script.includes("range.max")) return fault !== 'history';
      if (script.includes("data-written")) return fault !== 'details';
      if (script.includes("scrollIntoView")) return true;
      if (script.includes(").hidden")) return taps.at(-1) === replay + ' button[aria-label="Zatvori"]';
      assert.equal(selector, replay + ' [data-play]');
      if (state.playing || (fault === 'drift' && state.n > 10)) state.n++;
      return { ...state };
    },
    async until(probe) {
      const match = await probe();
      if (!match) throw new Error('Unmet device condition');
      return match;
    },
    async tap(selector) {
      taps.push(selector);
      if (selector === replay + ' [data-play]') state.playing = !state.playing;
      if (selector === replay + ' button[aria-label="Prikaži trake sesija"]') {
        assert.equal(taps.at(-2), replay + ' button[aria-label="Postavke"]');
        hidden = false;
      }
      if (!selector.startsWith(replay + ' #rp-lanes ')) return;
      assert.equal(hidden, false);
      const number = Number(selector.match(/button:nth-child\((\d+)\)$/)?.[1]);
      assert.ok([1, 2, 4].includes(number));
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
  assert.deepEqual(phone.taps.filter(s => s.includes('#rp-lanes')), [
    '[data-rp-window] #rp-lanes button:nth-child(2)',
    '[data-rp-window] #rp-lanes button:nth-child(4)',
    '[data-rp-window] #rp-lanes button:nth-child(1)',
  ]);
  assert.equal(phone.taps.filter(s => s.endsWith('[data-play]')).length, 4);
  assert.equal(phone.taps.at(-1), '#rp-details > details button[aria-label="Zaustavi reprodukciju sesije 2"]');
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

test('session lanes use their visible iOS button, including a differently formatted date', async () => {
  const phone = device();
  let selected;
  const native = [];
  const tap = replayTap({
    stage() {},
    execute: async (script, selector) => {
      if (selector.startsWith('#rp-details')) return 'null';
      assert.match(script, /innerText/);
      selected = selector;
      return 'Sesija ' + selector.match(/\((\d+)\)$/)[1] + ', 2. 10. 2026.';
    },
    nativeControls: run => run({
      visible: async predicate => {
        if (predicate.includes("XCUIElementTypeStaticText") || !predicate.includes("BEGINSWITH")) return null;
        assert.match(predicate, /XCUIElementTypeButton/);
        const prefix = predicate.match(/label BEGINSWITH "([^"]+)"/)[1];
        return ['Sesija 20, Oct 2', 'Sesija 2, Oct 2', 'Sesija 1, Oct 1'].find(s => s.startsWith(prefix));
      },
      named: async label => {
        assert.equal(label, 'Sesija 4, 2. 10. 2026.');
        return label;
      },
      click: async id => { native.push(id); await phone.tap(selected); },
    }),
    tap: async selector => {
      assert.ok(!selector.includes('#rp-lanes'));
      await phone.tap(selector);
    },
  });
  await checkReplay({ ...phone, tap });
  assert.deepEqual(native, ['Sesija 2, Oct 2', 'Sesija 4, 2. 10. 2026.', 'Sesija 1, Oct 1']);
});

test('a mismatched lane is never tapped, and a missing native target falls back to the same web button', async () => {
  const lane = '[data-rp-window] #rp-lanes button:nth-child(2)';
  const web = [];
  const select = label => replayTap({
    stage() {}, execute: async script => script.includes('elementFromPoint') ? 'null' : label, tap: selector => web.push(selector),
    nativeControls: run => run({ visible: async () => null, named: async () => null }),
  })(lane);
  await assert.rejects(select('Sesija 20, 2. 10. 2026.'), /Unexpected session lane/);
  assert.deepEqual(web, []);
  await select('Sesija 2, 2. 10. 2026.');
  assert.deepEqual(web, [lane]);
});

test('Safari resolves a delayed button and a separately exposed text span without matching lane 20', async () => {
  const lane = '[data-rp-window] #rp-lanes button:nth-child(2)';
  for (const kind of ['Button', 'StaticText']) {
    const tapped = [];
    let attempts = 0;
    await replayTap({
      stage() {}, execute: async () => 'Sesija 2, 2. 10. 2026.',
      tap: () => assert.fail('Unexpected web tap'),
      nativeControls: run => run({
        visible: async predicate => {
          assert.match(predicate, /label BEGINSWITH "Sesija 2," OR name BEGINSWITH "Sesija 2,"/);
          if (predicate.includes('XCUIElementTypeButton')) attempts++;
          return predicate.includes('XCUIElementType' + kind) && attempts === 2 ? kind : null;
        },
        named: async () => null,
        click: async id => { tapped.push(id); },
      }),
    })(lane);
    assert.deepEqual(tapped, [kind]);
  }
});

test('missing iOS lane uses a real touch relative to Settings only with visible matching geometry', async () => {
  const lane = '[data-rp-window] #rp-lanes button:nth-child(2)';
  const settings = { x: 321, y: 534, width: 44, height: 44 };
  const boxes = { scale: 1, viewport: { x: 0, y: 0, width: 393, height: 740 }, lane: { x: 9, y: 395, width: 374, height: 44 }, settings };
  const run = async (positions, width = 44, native = null, screen = { x: 0, y: 0, width: 393, height: 852 }) => {
    const taps = [];
    await replayTap({
      stage() {},
      execute: async (script, selector) => {
        assert.equal(selector, lane);
        return script.includes('elementFromPoint') ? JSON.stringify(positions) : 'Sesija 2, 2. 10. 2026.';
      },
      tap: selector => taps.push(selector),
      nativeControls: act => act({
        visible: async predicate => predicate.includes('label == "Postavke"') ? 'gear' : null,
        named: async () => null,
        windowRect: async () => screen,
        rect: async id => {
          assert.equal(id, 'gear');
          return native ?? { ...settings, y: 630, width };
        },
        touch: async point => { taps.push(point); },
      }),
    })(lane);
    return taps;
  };
  assert.deepEqual(await run(boxes), [{ x: 196, y: 513 }]);
  assert.deepEqual(await run(boxes, 88), [lane]);
  assert.deepEqual(await run({ ...boxes, lane: null }), [lane]);
  assert.deepEqual(await run({ ...boxes, scale: 1.5 }), [lane]);
  assert.deepEqual(await run({ ...boxes, scale: 0.99999 }), [{ x: 196, y: 513 }]);
  const zoom = { ...boxes, scale: 1.5, viewport: { x: 130, y: 240, width: 262, height: 450 } };
  const native = { x: 286.5, y: 530, width: 66, height: 66 };
  assert.deepEqual(await run(zoom, 66, native), [{ x: 99, y: 355 }]);
  assert.deepEqual(await run({ ...zoom, viewport: { ...zoom.viewport, y: 450 } }, 66, native), [lane]);
  assert.deepEqual(await run({ ...zoom, viewport: null }, 66, native), [lane]);
  // Observed iPhone 15 metrics. WebDriver omitted the scale property.
  const missing = { ...boxes, scale: undefined, viewport: { ...boxes.viewport, height: 659, offsetTop: 0, offsetLeft: 0 } };
  assert.deepEqual(await run(missing), [{ x: 196, y: 513 }]);
  assert.deepEqual(await run({ ...zoom, scale: undefined }, 66, native), [lane]);
  assert.deepEqual(await run({ ...missing, viewport: { ...missing.viewport, offsetTop: 1 } }), [lane]);
  assert.deepEqual(await run(missing, 44, null, null), [lane]);
  assert.deepEqual(await run(missing, 44, null, { x: 0, y: 0, width: 852, height: 393 }), [lane]);
  assert.deepEqual(await run(missing, 44, null, { x: 0, y: 0, width: 393, height: 575 }), [lane]);
  for (const scale of [null, 0, -1, NaN, Infinity]) assert.deepEqual(await run({ ...boxes, scale }), [lane]);
});

test('details use the visible panel button after the player closes and never tap an unverified anchor', async () => {
  const panel = '#rp-details > details ';
  const selectors = [
    panel + '> summary',
    panel + '[role=group][aria-label="Sesije"] button:nth-child(2)',
    panel + 'button[aria-label="Reproduciraj samo sesiju 2"]',
    panel + 'button[aria-label="Zaustavi reprodukciju sesije 2"]',
  ];
  const anchor = { x: 0, y: 365, width: 156, height: 44 };
  const geometry = {
    lane: { x: 0, y: 459, width: 393, height: 70 }, settings: anchor, scale: 1,
    viewport: { x: 0, y: 0, width: 393, height: 659 },
  };
  const run = async (positions, named) => {
    const calls = [];
    const tap = replayTap({
      stage() {},
      tap: selector => calls.push(selector),
      execute: async (script, selector, settings, label) => {
        assert.match(script, /#rp-details button/);
        assert.equal(settings, null);
        assert.equal(label, 'Otvori u reprodukciji');
        assert.ok(selectors.includes(selector));
        return JSON.stringify(positions);
      },
      nativeControls: fn => fn({
        visible: async predicate => predicate.includes('Otvori u reprodukciji') ? 'anchor' : named,
        click: async id => calls.push(id),
        rect: async id => {
          assert.equal(id, 'anchor');
          return { ...anchor, y: anchor.y + 94 };
        },
        touch: async point => { calls.push(point); },
      }),
    });
    for (const selector of selectors) await tap(selector);
    return calls;
  };
  assert.deepEqual(await run(geometry), selectors.map(() => ({ x: 197, y: 588 })));
  assert.deepEqual(await run(geometry, 'direct'), selectors.map(() => 'direct'));
  assert.deepEqual(await run({ ...geometry, settings: null }), selectors);
  assert.deepEqual(await run({ ...geometry, scale: 2 }), selectors);
});

function closeProbe() {
  const handlers = new Map();
  const opener = { textContent: 'Reproduciraj cijeli rad', matches: t => t === 'button', closest: () => null };
  const win = {
    document: { activeElement: opener },
    addEventListener(type, handler, options) {
      assert.deepEqual(options, { capture: true, passive: true });
      handlers.set(type, handler);
    },
    removeEventListener(type, handler, capture) {
      assert.equal(capture, true);
      assert.equal(handler, handlers.get(type));
      handlers.delete(type);
    },
  };
  observeReplayClose(win);
  const close = { closest: s => s.includes('Zatvori') ? close : null };
  const paragraph = { closest: s => s.includes('data-open-paragraph') ? paragraph : null };
  const send = (type, target, more = {}) => handlers.get(type)({
    type, target, isTrusted: true, pointerType: 'touch', isPrimary: true, ...more,
  });
  const read = phase => win.replayCloseProbe(phase);
  return { win, handlers, close, paragraph, send, read };
}

test('the offline replay observes a trusted close and a new touch before returning focus to the same paragraph', () => {
  const { win, close, paragraph, send, read, handlers } = closeProbe();
  send('pointerdown', close);
  send('click', close);
  assert.equal(read('closed'), 'closed');
  assert.equal(read('ready'), 'ready');
  send('pointerdown', paragraph);
  send('click', paragraph);
  assert.equal(read('opened'), 'opened');
  assert.equal(handlers.size, 0);
  win.document.activeElement = paragraph;
  assert.equal(read('returned'), 'returned');
  read('stop');
  assert.equal(win.replayCloseProbe, undefined);
});

test('delayed clicks, lost focus and incomplete gestures cannot open history by accident', () => {
  for (const fault of ['late', 'focus', 'cancel', 'mouse', 'synthetic', 'missing', 'wrong', 'return']) {
    const { win, close, paragraph, send, read } = closeProbe();
    send('pointerdown', close, { pointerType: fault === 'mouse' ? 'mouse' : 'touch' });
    if (fault === 'cancel') send('pointercancel', close);
    send('click', close);
    if (fault === 'late') send('click', paragraph);
    if (fault === 'focus') win.document.activeElement = null;
    read('ready');
    if (fault !== 'missing') send('pointerdown', paragraph, { isTrusted: fault !== 'synthetic' });
    send('click', fault === 'wrong' ? close : paragraph);
    assert.equal(read('opened') === 'opened', fault === 'return', fault);
    assert.notEqual(read('returned'), 'returned');
  }
});
