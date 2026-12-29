import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { setTimeout as sleep } from 'node:timers/promises';

const replay = '[data-rp-window]';
const play = replay + ' [data-play]';
const lanes = replay + ' #rp-lanes';
const settings = replay + ' button[aria-label="Postavke"]';
const position = replay + ' [data-rp-track] input[type=range]';

// WebKit can lose Web Crypto after a navigation to about:blank. Create an
// empty document in place in the disposable HTTPS tab, before any transfer.
export async function preparePage(execute) {
  const ok = await execute(`
    if (location.href !== 'https://example.com/' || !window.isSecureContext || !window.crypto?.subtle) return false;
    const head = document.createElement('head');
    const policy = document.createElement('meta');
    policy.httpEquiv = 'Content-Security-Policy';
    policy.content = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";
    head.append(policy);
    document.documentElement.replaceChildren(head, document.createElement('body'));
    window.parts = [];
    return true;
  `);
  if (!ok) throw new Error('Expected secure test context');
}

export async function loadReplay(execute, stage) {
  stage('secure replay document');
  await preparePage(execute);
  stage('read replay bundle');
  const dist = new URL('../../packages/app/test-results/browserstack/', import.meta.url);
  const [css, js] = await Promise.all(['player.css', 'player.js'].map(name => readFile(new URL(name, dist), 'utf8')));
  const payload = gzipSync(css).toString('base64');
  stage('transfer replay styles');
  for (let i = 0; i < payload.length; i += 192000) {
    await execute('window.parts.push(arguments[0]);', payload.slice(i, i + 192000));
  }
  stage('install replay styles');
  await execute(`
    document.documentElement.lang = 'hr';
    document.documentElement.dataset.theme = 'dark';
    const viewport = document.createElement('meta');
    viewport.name = 'viewport';
    viewport.content = 'width=device-width,initial-scale=1';
    document.head.append(viewport);
    const root = document.createElement('div');
    root.id = 'app';
    document.body.append(root);
    const bytes = Uint8Array.from(atob(window.parts.join('')), c => c.charCodeAt(0));
    delete window.parts;
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    window.stylesReady = new Response(stream).text().then(text => {
      const styles = new CSSStyleSheet();
      styles.replaceSync(text);
      // Install the bundled fonts as binary faces, with no external requests.
      for (let i = styles.cssRules.length - 1; i >= 0; i--) {
        const rule = styles.cssRules[i];
        if (rule.type !== CSSRule.FONT_FACE_RULE) continue;
        const prop = key => rule.style.getPropertyValue(key);
        const data = prop('src').split('base64,')[1];
        if (!data) continue;
        const buffer = Uint8Array.from(atob(data.split(')')[0].replaceAll('"', '')), c => c.charCodeAt(0));
        document.fonts.add(new FontFace(prop('font-family'), buffer, {
          style: prop('font-style') || 'normal', weight: prop('font-weight') || 'normal',
          unicodeRange: prop('unicode-range') || 'U+0-10FFFF'
        }));
        styles.deleteRule(i);
      }
      document.adoptedStyleSheets = [styles];
    });
  `);
  // WebDriver runs the compiled test entry in the empty test document.
  // No inline script tags, CSP changes or JavaScript evaluation of page data.
  stage('transfer replay script');
  await execute(`if (location.href !== 'https://example.com/' || !window.stylesReady) throw Error('Wrong page');
    window.stylesReady.then(() => { ${js}\n });`);
}

function lanePoint({ lane, settings, scale, viewport }, native) {
  const valid = box => box && [box.x, box.y, box.width, box.height].every(Number.isFinite) &&
    box.width > 0 && box.height > 0;
  if (![lane, settings, native, viewport].every(valid) || !Number.isFinite(scale) || scale <= 0) return "invalid metrics";
  if (Math.abs(settings.width * scale - native.width) > 2 ||
      Math.abs(settings.height * scale - native.height) > 2) return "anchor size";
  // DOM boxes and visualViewport offsets are in CSS pixels. XCUITest uses
  // screen points. Anchor both axes at Settings so Safari's toolbar and
  // viewport offsets cancel; never apply the device pixel ratio a second time.
  const center = box => ({
    x: (box.x + box.width / 2 - viewport.x) * scale,
    y: (box.y + box.height / 2 - viewport.y) * scale,
  });
  const a = center(lane), b = center(settings);
  const inside = point => point.x > 0 && point.x < viewport.width * scale &&
    point.y > 0 && point.y < viewport.height * scale;
  if (!inside(a) || !inside(b)) return "outside viewport";
  const x = Math.round(native.x + native.width / 2 + a.x - b.x);
  const y = Math.round(native.y + native.height / 2 + a.y - b.y);
  return x > 0 && y > 0 ? { x, y } : "outside screen";
}

const details = '#rp-details > details ';
const detailTargets = new Map([
  [details + '> summary', 'Detalji sesija i povijest odlomaka'],
  [details + '[role=group][aria-label="Sesije"] button:nth-child(2)', 'Sesija 2'],
  [details + 'button[aria-label="Reproduciraj samo sesiju 2"]', 'Reproduciraj samo sesiju 2'],
  [details + 'button[aria-label="Zaustavi reprodukciju sesije 2"]', 'Zaustavi reprodukciju sesije 2'],
]);
const buttonNamed = label => 'type == "XCUIElementTypeButton" AND (label == "' + label + '" OR name == "' + label + '")';

// SessionRows buttons are named by their visible first span, not aria-label.
// Safari's toolbar can offset a web click onto another lane. Prefer the
// visible iOS button and tolerate date formatting differences only after the
// complete "Sesija n," prefix. No arbitrary page text enters the predicate.
export function replayTap({ execute, nativeControls, tap, stage }) {
  const calibratedTap = async (selector, number) => {
    // After leaving the replay window Settings is hidden. In the details
    // panel use its own visible button as the anchor for the same measurement.
    const anchor = number === null ? "Otvori u reprodukciji" : "Postavke";
    // Transport one snapshot as a string. Undefined scale stays absent while
    // invalid numeric values become null and must not enable a fallback.
    const boxes = JSON.parse(await execute(`
      const lane = document.querySelector(arguments[0]);
      const box = el => {
        if (!el) return null;
        const { x, y, width, height } = el.getBoundingClientRect();
        if (!el.contains(document.elementFromPoint(x + width / 2, y + height / 2))) return null;
        return { x, y, width, height };
      };
      const anchors = arguments[1] ? [document.querySelector(arguments[1])] :
        [...document.querySelectorAll('#rp-details button')].filter(el =>
          (el.getAttribute('aria-label') || el.innerText).trim() === arguments[2] && box(el));
      const settings = anchors.length === 1 ? anchors[0] : null;
      const view = window.visualViewport;
      const origin = document.documentElement.getBoundingClientRect();
      return JSON.stringify({ lane: box(lane), settings: box(settings), scale: view?.scale,
        viewport: view && { x: origin.left + view.pageLeft, y: origin.top + view.pageTop,
          offsetLeft: view.offsetLeft, offsetTop: view.offsetTop, width: view.width, height: view.height } });
    `, selector, number === null ? null : settings, anchor));
    let reason = "missing geometry", dimensions = null;
    let scale = boxes?.scale, screen = null;
    const calibrated = boxes?.lane && boxes.settings && boxes.viewport &&
      await nativeControls(async ({ visible, rect, windowRect, touch }) => {
        const id = await visible(buttonNamed(anchor));
        if (!id) { reason = "missing anchor"; return false; }
        const native = await rect(id);
        dimensions = [boxes.settings.width, boxes.settings.height, native?.width, native?.height];
        // On a full-width portrait Safari page a missing visualViewport.scale
        // can be measured in native points. Still require both anchor dimensions.
        if (scale === undefined) {
          screen = await windowRect();
          const view = boxes.viewport;
          if (!screen || screen.x !== 0 || screen.y !== 0 || view.offsetLeft !== 0 || view.offsetTop !== 0 ||
              !Number.isFinite(screen.width) || !Number.isFinite(screen.height) ||
              screen.width <= 0 || screen.height < screen.width || view.height * screen.width / view.width > screen.height + 2) {
            reason = "invalid window";
            return false;
          }
          scale = screen.width / view.width;
        }
        const point = lanePoint({ ...boxes, scale }, native);
        if (typeof point === "string") { reason = point; return false; }
        if (screen && (point.x >= screen.width || point.y >= screen.height)) { reason = "outside screen"; return false; }
        stage('native replay touch ' + (number ?? selector));
        await touch(point);
        return true;
      });
    console.log('Replay session', number ?? selector, calibrated ? 'touch' : 'web',
      { laneVisible: !!boxes?.lane, anchorVisible: !!boxes?.settings, reason: calibrated ? null : reason, dimensions,
        scale, scaleSource: screen ? "window" : "viewport", screen, viewport: boxes?.viewport });
    if (!calibrated) await tap(selector);
  };
  return async selector => {
    const detail = detailTargets.get(selector);
    if (detail) {
      // Only the four fixed details controls enter the native predicate.
      const clicked = await nativeControls(async ({ visible, click }) => {
        const id = await visible(buttonNamed(detail));
        if (!id) return false;
        stage('native replay details ' + selector);
        await click(id);
        return true;
      });
      if (clicked) return console.log('Replay details native', selector);
      return calibratedTap(selector, null);
    }
    if (!selector.startsWith(lanes + ' button:nth-child(')) return tap(selector);
    const number = selector.match(/:nth-child\(([1-9]\d*)\)$/)?.[1];
    if (!number) throw new Error('Invalid session lane');
    stage('locate replay session ' + number);
    const label = await execute(`
      const button = document.querySelector(arguments[0]);
      return button?.querySelector('span:not([aria-hidden])')?.innerText.trim();
    `, selector);
    const prefix = 'Sesija ' + number + ',';
    if (!label?.startsWith(prefix)) throw new Error('Unexpected session lane');
    const match = '(label BEGINSWITH "' + prefix + '" OR name BEGINSWITH "' + prefix + '")';
    const target = await nativeControls(async ({ visible, named, click }) => {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt) await sleep(350);
        const button = await visible('type == "XCUIElementTypeButton" AND ' + match);
        // WebKit can expose the first span separately from the unnamed control.
        const span = !button && await visible('type == "XCUIElementTypeStaticText" AND ' + match);
        const id = button || span || await named(label);
        if (!id) continue;
        stage('native replay session ' + number);
        await click(id);
        return (button ? 'button' : span ? 'span' : 'name') + (attempt ? '-delayed' : '');
      }
      return null;
    });
    if (target) return console.log('Replay session', number, 'native', target);
    return calibratedTap(selector, number);
  };
}

// Runs in the offline replay page. Observe the real touches before the product
// handles them. Never cancel, redirect or manufacture a click to pass the test.
export function observeReplayClose(win) {
  const close = '[data-rp-window] button[aria-label="Zatvori"]';
  const next = '[data-session-panel] [data-open-paragraph]';
  let phase = 'start';
  let paragraph;
  function observe(event) {
    if (!event.isTrusted) return;
    if (event.type === 'pointercancel') {
      phase = 'cancelled';
    } else if (event.type === 'pointerdown') {
      if (!event.isPrimary || event.pointerType !== 'touch') phase = 'missing touch';
      else if (phase === 'start' && event.target.closest(close)) phase = 'closing';
      else if (phase === 'ready' && (paragraph = event.target.closest(next))) phase = 'opening';
      else phase = 'unexpected touch';
    } else if (phase === 'closing' && event.target.closest(close)) phase = 'closed';
    else if (phase === 'opening' && event.target.closest(next) === paragraph) phase = 'opened';
    else phase = 'unexpected click';
  }
  const events = ['pointerdown', 'pointercancel', 'click'];
  for (const type of events) win.addEventListener(type, observe, { capture: true, passive: true });
  win.replayCloseProbe = action => {
    const active = win.document.activeElement;
    if (action === 'ready' && phase === 'closed') {
      phase = active?.matches('button') && active.textContent.trim() === 'Reproduciraj cijeli rad'
        && !active.closest('[data-rp-window]') ? 'ready' : 'focus lost';
    }
    if (action === 'returned' && phase === 'opened') phase = active === paragraph ? 'returned' : 'focus lost';
    if (action === 'opened' || action === 'stop') {
      for (const type of events.splice(0)) win.removeEventListener(type, observe, true);
    }
    if (action === 'stop') delete win.replayCloseProbe;
    return phase;
  };
}

export async function checkReplay({ execute, until, tap, rotate, snapshot }) {
  const read = () => execute(`
    const [button, rows, range, options] = Array.from(arguments, s => document.querySelector(s));
    if (!button || !rows || !range || !options) return null;
    const r = button.getBoundingClientRect();
    const visible = el => {
      const b = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
    };
    return {
      n: Number(range.value), session: Array.from(rows.querySelectorAll('button')).findIndex(b => b.getAttribute('aria-current') === 'step') + 1,
      playing: button.getAttribute('aria-pressed') === 'true',
      ready: visible(button) && visible(options) && Math.abs(r.x + r.width / 2 - innerWidth / 2) <= 2
    };
  `, play, lanes, position, settings);
  const expect = predicate => until(async () => {
    const state = await read();
    return state?.ready && predicate(state) && state;
  });
  const press = async selector => {
    await until(() => execute(`
      const el = document.querySelector(arguments[0]);
      if (!el?.getClientRects().length) return false;
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      return true;
    `, selector));
    await tap(selector);
  };
  // On narrow screens the session lanes open from Settings. They stay open after a jump.
  const choose = async number => {
    if (await execute('return document.querySelector(arguments[0]).hidden', lanes)) {
      await press(settings);
      await press(replay + ' button[aria-label="Prikaži trake sesija"]');
    }
    await press(lanes + ' button:nth-child(' + number + ')');
  };
  const first = await expect(s => s.session === 1 && !s.playing);
  await snapshot('session-1');
  await choose(2);
  const second = await expect(s => s.session === 2 && !s.playing && s.n > first.n);
  await snapshot('session-2');
  let paused = second;
  for (const label of ['pause', 'resume-pause']) {
    await tap(play);
    const moving = await expect(s => s.playing && s.n > paused.n && s.session === 2);
    await tap(play);
    paused = await expect(s => !s.playing && s.n >= moving.n && s.session === 2);
    await sleep(600);
    const still = await read();
    if (still?.n !== paused.n || still.playing) throw new Error('Playback moved while paused');
    await snapshot(label);
  }
  for (const orientation of ['LANDSCAPE', 'PORTRAIT']) {
    await rotate(orientation);
    await expect(s => !s.playing && s.session === 2 && s.n === paused.n);
    await snapshot('session-' + orientation.toLowerCase());
  }
  await choose(4);
  await expect(s => s.session === 4 && !s.playing && s.n > paused.n);
  const image = replay + ' [data-rich="image"] canvas';
  await until(() => execute(`
    const canvas = document.querySelector(arguments[0]);
    if (!canvas) return false;
    canvas.closest('figure').scrollIntoView({ block: 'center', behavior: 'instant' });
    return !canvas.hidden && canvas.width === 32 && canvas.height === 16;
  `, image));
  await until(() => execute(`
    const sheet = document.querySelector('[data-rp-window] [role=document]');
    return sheet?.querySelector('u')?.textContent === 'Obilazak'
      && sheet.querySelector('table td')?.textContent === 'Javor'
      && !!sheet.querySelector('[data-rich=formula] math')
      && sheet.querySelector('figure canvas')?.getClientRects().length > 0;
  `));
  await snapshot('rich-document');
  await choose(1);
  await expect(s => s.session === 1 && s.n === first.n && !s.playing);
  await snapshot('session-return');
  const panel = '[data-session-panel]';
  const verifyClose = async phase => {
    const seen = await execute('return window.replayCloseProbe(arguments[0])', phase);
    if (seen !== phase) throw new Error('Replay close: expected ' + phase + ', saw ' + seen);
  };
  await execute('(' + observeReplayClose.toString() + ')(window)');
  try {
    await tap(replay + ' button[aria-label="Zatvori"]');
    await until(() => execute("return document.querySelector('[data-rp-window]').hidden"));
    // Observe the delayed-click window before allowing another pointerdown.
    await verifyClose('closed');
    await sleep(800);
    await verifyClose('ready');
    await press(panel + ' [data-open-paragraph]');
    await verifyClose('opened');
    const history = replay + ' #rp-paragraph';
    await press(history + ' div:not([data-find-moment]) > button[aria-expanded]');
    const sentence = history + ' input[aria-label="Promjene odabrane rečenice"]';
    await press(sentence);
    await until(() => execute(`
      const range = document.querySelector(arguments[0]);
      return range && Number(range.value) > 0 && Number(range.value) < Number(range.max)
        && document.querySelector('#rp-paragraph').open;
    `, sentence));
    await snapshot('sentence-history');
    await press(history + ' button[aria-label="Zatvori prozor"]');
    await press(replay + ' button[aria-label="Zatvori"]');
    await until(() => execute("return document.querySelector('[data-rp-window]').hidden"));
    await verifyClose('returned');
  } finally {
    await execute("window.replayCloseProbe('stop')");
  }
  await press(panel + ' button[aria-controls="rp-details"]');
  await press('#rp-details > details > summary');
  await press(details + '[role=group][aria-label="Sesije"] button:nth-child(2)');
  await press(details + 'button[aria-label="Reproduciraj samo sesiju 2"]');
  await until(() => execute(`
    const line = document.querySelector('#rp-details > details [data-lane]');
    const range = document.querySelector('#rp-details > details input[aria-label="Promjena u sesiji"]');
    return line && Number(range?.value) > Number(line.dataset.first)
      && line.querySelector('[data-written]').innerText.trim().length > 0
      && !!document.querySelector('#rp-details > details button[aria-label="Zaustavi reprodukciju sesije 2"]')
      && document.querySelector('[data-rp-window]').hidden;
  `));
  await snapshot('session-details');
  await press(details + 'button[aria-label="Zaustavi reprodukciju sesije 2"]');
}
