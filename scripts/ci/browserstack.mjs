import { setTimeout as sleep } from 'node:timers/promises';
import { checkReplay, loadReplay } from './browserstack-replay.mjs';
import { exercise } from './browserstack-scenario.mjs';

const devices = {
  iphone: ['iPhone 15', '17', 'Safari'],
  samsung: ['Samsung Galaxy S23', '13.0', 'Chrome'],
};
const phone = process.argv[2];
const replayOnly = process.env.REPLAY_ONLY === 'true';
if (replayOnly && phone !== 'iphone') throw new Error('Replay requires iphone');
if (!Object.hasOwn(devices, phone)) throw new Error('Expected iphone or samsung');
const [deviceName, osVersion, browserName] = devices[phone];
const { STAGING_URL, BROWSERSTACK_USERNAME, BROWSERSTACK_ACCESS_KEY, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT } = process.env;
if (!BROWSERSTACK_USERNAME || !BROWSERSTACK_ACCESS_KEY || (!replayOnly && !/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(STAGING_URL)))
  throw new Error('Configure BrowserStack and the staging origin');
const auth = Buffer.from(BROWSERSTACK_USERNAME + ':' + BROWSERSTACK_ACCESS_KEY).toString('base64');
const endpoint = 'https://hub-cloud.browserstack.com/wd/hub/session';
const elementKey = 'element-6066-11e4-a52e-4f735466cecf';
let session = '';
let stage = 'connect';
let passed = false;

// Only report the step and HTTP status. Provider errors can contain the URL.
async function command(path, body, method = 'POST') {
  const timeout = !session ? 150000 : path === '/url' ? 120000 : 60000;
  const response = await fetch(endpoint + session + path, {
    method, redirect: 'error', signal: AbortSignal.timeout(timeout),
    headers: { Authorization: 'Basic ' + auth, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const kind = data?.value?.error;
    const known = ['element click intercepted', 'element not interactable', 'invalid argument',
      'invalid element state', 'stale element reference', 'unknown command', 'unsupported operation'];
    if (known.includes(kind)) console.error('WebDriver:', kind);
    throw new Error('HTTP ' + response.status);
  }
  if (method === 'DELETE') return;
  const { value } = await response.json();
  if (value?.error) throw new Error('WebDriver command failed');
  return value;
}
const execute = (script, ...args) => command('/execute/sync', { script, args });
async function until(probe, limit = 35000) {
  const deadline = Date.now() + limit;
  do {
    const result = await probe();
    if (result) return result;
    await sleep(350);
  } while (Date.now() < deadline);
  throw new Error('Timeout');
}
async function element(selector) {
  const el = await until(() => execute(
    'const e = document.querySelector(arguments[0]); return e?.getClientRects().length ? e : null;', selector));
  if (!el[elementKey]) throw new Error('Element missing');
  return '/element/' + encodeURIComponent(el[elementKey]);
}
// Log only timings, counts and flags, never page content or provider responses.
async function reportLoad() {
  try {
    const metrics = await execute(`
      const n = performance.getEntriesByType('navigation')[0];
      const editor = document.querySelector('#writing');
      const scripts = performance.getEntriesByType('resource').filter(
        r => r.name.includes('/ogledni-rad/') && r.name.endsWith('.js'));
      return {
        responseMs: n?.responseStart >= 0 ? Math.round(n.responseStart) : null,
        domMs: Math.round(n?.domContentLoadedEventEnd ?? 0),
        elapsedMs: Math.round(performance.now()),
        scripts: scripts.length,
        scriptMs: scripts.length ? Math.round(Math.max(...scripts.map(r => r.responseEnd))
          - Math.min(...scripts.map(r => r.startTime))) : 0,
        hasEditor: !!editor, editable: !!editor?.isContentEditable,
        focused: !!editor && document.activeElement === editor,
        typing: document.body.classList.contains('typing'),
        hasAlert: !!document.querySelector('[role="alert"]')
      };`);
    console.log(phone, 'load', JSON.stringify(metrics));
  } catch { console.log(phone, 'load metrics unavailable'); }
}
// Safari's web coordinates can shift when the software keyboard opens.
// Ask iOS to locate and tap the same accessible button on the device.
async function tapKeyboardInSafari() {
  const web = await command('/context', undefined, 'GET');
  if (!web || web === 'NATIVE_APP') throw new Error('Missing Safari context');
  await command('/context', { name: 'NATIVE_APP' });
  try {
    const control = await command('/element', { using: 'accessibility id', value: 'Spusti tipkovnicu' });
    if (!control?.[elementKey]) throw new Error('Missing native control');
    await command('/element/' + encodeURIComponent(control[elementKey]) + '/click', {});
  } finally {
    await command('/context', { name: web });
  }
}
// Use the iOS picker itself. Setting select.value in JavaScript would hide
// broken touch targets and a picker that never opens.
async function chooseSession(selector, number) {
  stage = 'session choice ' + number;
  const label = await execute(
    'return Array.from(document.querySelector(arguments[0]).options).find(o => Number(o.value) === arguments[1]).textContent',
    selector, number);
  const web = await command('/context', undefined, 'GET');
  if (!web || web === 'NATIVE_APP') throw new Error('Missing Safari context');
  await actions.tap(selector);
  stage = 'native session ' + number;
  await command('/context', { name: 'NATIVE_APP' });
  try {
    const find = async (using, value) => (await command('/elements', { using, value }))[0]?.[elementKey];
    const click = id => command('/element/' + encodeURIComponent(id) + '/click', {});
    const choice = await until(async () => {
      const item = await find('accessibility id', label);
      if (item) return { item };
      const wheel = await find('class name', 'XCUIElementTypePickerWheel');
      return wheel && { wheel };
    }, 10000);
    if (choice.item) {
      await click(choice.item);
    } else {
      await command('/element/' + encodeURIComponent(choice.wheel) + '/value', { text: label, value: [label] });
      const done = await find('accessibility id', 'Done') || await find('accessibility id', 'Gotovo');
      if (done) await click(done);
    }
  } finally {
    await command('/context', { name: web });
  }
}

const actions = {
  async wait(selector, text = '', limit) {
    stage = 'wait ' + selector;
    return until(() => execute(
      'const e = document.querySelector(arguments[0]); return e?.getClientRects().length && e.innerText.includes(arguments[1]) && e.innerText;',
      selector, text), limit);
  },
  async tap(selector) {
    stage = 'tap ' + selector;
    await command(await element(selector) + '/click', {});
  },
  async type(selector, text) {
    stage = 'editor focus';
    const focused = () => execute('return document.activeElement === document.querySelector(arguments[0])', selector);
    if (phone === 'iphone') {
      await sleep(600);
      if (!await focused()) {
        console.log(phone, 'paragraph not focused, trying the writing control');
        await actions.tap('#dock [data-act="startWriting"]');
        stage = 'editor focus after writing control';
      }
    }
    await until(focused);
    stage = 'text input';
    const length = () => execute('return document.querySelector(arguments[0]).textContent.length', selector);
    const before = await length();
    await command(await element(selector) + '/value', { text, value: [...text] });
    // Safari can acknowledge element sendKeys without inserting anything into a
    // contenteditable. Retry only an unchanged field, using real key actions.
    await sleep(600);
    if (phone === 'iphone' && await length() === before) {
      stage = 'focused keyboard input';
      console.log(phone, 'retry with keyboard actions');
      await command('/actions', { actions: [{ type: 'key', id: 'keyboard',
        actions: [...text].flatMap(value => [{ type: 'keyDown', value }, { type: 'keyUp', value }]),
      }] });
    }
  },
  async dismissKeyboard() {
    stage = 'dismiss keyboard';
    const button = '#dock [data-act="keyboard"]';
    const closed = () => execute(`
      return window.__keyboardButtonHit === true &&
        !document.body.classList.contains('typing') &&
        document.activeElement !== document.querySelector('#writing') &&
        !!document.querySelector('#dock .mob')?.getClientRects().length;
    `);
    // Wait for the software keyboard animation before locating the dock.
    await sleep(600);
    await execute(`
      const control = document.querySelector(arguments[0]);
      window.__keyboardButtonHit = false;
      for (const event of ['touchend', 'click']) {
        control.addEventListener(event, () => { window.__keyboardButtonHit = true; }, { once: true });
      }
    `, button);
    if (phone === 'iphone') {
      stage = 'iOS keyboard button';
      const geometry = await execute(`
        const r = document.querySelector(arguments[0]).getBoundingClientRect();
        const v = window.visualViewport;
        return [r.top, r.bottom, v.offsetTop, v.height, v.scale].map(n => Math.round(n * 100) / 100);
      `, button);
      console.log(phone, 'button top/bottom, viewport offset/height/scale', geometry);
      try {
        await tapKeyboardInSafari();
        console.log(phone, 'native keyboard tap sent');
      } catch {
        console.log(phone, 'native tap unavailable');
        if (!await closed()) await actions.tap(button);
      }
    } else {
      await actions.tap(button);
    }
    stage = 'wait for keyboard dismissal';
    try {
      await until(closed, 6000);
    } catch (error) {
      console.log(phone, 'keyboard hit', await execute('return window.__keyboardButtonHit === true'));
      throw error;
    }
    console.log(phone, 'keyboard control OK');
    await sleep(450);
  },
  async rotate(orientation) {
    stage = 'rotate ' + orientation;
    await command('/orientation', { orientation });
    await until(() => execute('return (innerWidth > innerHeight) === arguments[0]', orientation === 'LANDSCAPE'));
  },
  async snapshot(label) {
    stage = 'layout ' + label;
    await until(() => execute('return document.documentElement.scrollWidth <= innerWidth + 1'));
    console.log(phone, label, 'OK');
    if (label === 'student') await reportLoad();
  },
};
try {
  const result = await command('', { capabilities: { alwaysMatch: {
    browserName,
    // A JS click on an iOS paragraph can leave the keyboard closed.
    ...(phone === 'iphone' ? { 'appium:nativeWebTap': true } : {}),
    'bstack:options': {
      deviceName, osVersion, realMobile: 'true', deviceOrientation: 'portrait',
      projectName: 'Ductura', buildName: (replayOnly ? 'Replay ' : 'Staging ') + GITHUB_RUN_ID + '-' + GITHUB_RUN_ATTEMPT,
      sessionName: replayOnly ? 'Session replay iPhone' : 'Sample work ' + phone, video: true,
    },
  } } });
  if (!result.sessionId) throw new Error('Missing session');
  session = '/' + encodeURIComponent(result.sessionId);
  if (replayOnly) {
    // Bootstrap a secure, non-Ductura browser context for Web Crypto.
    // Send no test data to this static HTTPS page.
    stage = 'prepare secure context';
    await command('/url', { url: 'https://example.com/' });
    if (!await execute("return location.origin === 'https://example.com' && isSecureContext"))
      throw new Error('Unexpected origin');
  } else {
    stage = 'open sample';
    await command('/url', { url: STAGING_URL + '/aplikacija/ogledni-rad' });
    await exercise(actions);
  }
  if (phone === 'iphone') {
    stage = 'open blank document for replay';
    await execute("setTimeout(() => location.replace('about:blank'), 50)");
    await sleep(500);
    await until(() => execute("return location.href === 'about:blank' && document.readyState === 'complete'"));
    stage = 'load session player';
    await loadReplay(execute);
    await checkReplay({ ...actions, execute, until, choose: chooseSession });
  }
  passed = true;
} catch (error) {
  let reason = 'driver error';
  if (/^HTTP \d{3}$/.test(error.message)) reason = error.message;
  else if (error.name === 'TimeoutError') reason = 'command timeout';
  else if (error.message === 'Timeout') reason = 'condition timeout';
  console.error('BrowserStack failed:', stage, reason);
  if (session) await reportLoad();
  process.exitCode = 1;
} finally {
  if (session) {
    try {
      await execute('browserstack_executor: ' + JSON.stringify({
        action: 'setSessionStatus',
        arguments: { status: passed ? 'passed' : 'failed', reason: passed ? 'Device checks passed' : stage },
      }));
    } catch { console.error('Could not report result'); process.exitCode = 1; }
    try { await command('', undefined, 'DELETE'); }
    catch { console.error('Could not close device'); process.exitCode = 1; }
  }
}
