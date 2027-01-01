import { setTimeout as sleep } from 'node:timers/promises';
import { checkReplay, loadReplay, replayTap } from './browserstack-replay.mjs';
import { checkTeacher } from './browserstack-teacher.mjs';
import { checkNotifications } from './browserstack-notifications.mjs';
import { checkEditor, resumeSafariWriting } from './browserstack-editor.mjs';
import { exercise } from './browserstack-scenario.mjs';

const devices = {
  iphone: ['iPhone 15', '17', 'Safari'],
  samsung: ['Samsung Galaxy S23', '13.0', 'Chrome'],
};
const phone = process.argv[2];
const replayOnly = process.env.REPLAY_ONLY === 'true';
const editorOnly = process.env.EDITOR_ONLY === 'true';
const notificationsOnly = process.env.NOTIFICATIONS_ONLY === 'true';
const teacherOnly = process.env.TEACHER_ONLY === 'true';
if (teacherOnly && (phone !== 'iphone' || notificationsOnly || replayOnly || editorOnly || process.env.STAGING_URL))
  throw new Error('Expected isolated teacher iPhone run');
const offline = teacherOnly || notificationsOnly || replayOnly || editorOnly;
if (notificationsOnly && (phone !== 'iphone' || replayOnly || editorOnly)) throw new Error('Expected dedicated iPhone run');
if (editorOnly && replayOnly) throw new Error('Editor requires a dedicated run');
if (replayOnly && phone !== 'iphone') throw new Error('Replay requires iphone');
if (!Object.hasOwn(devices, phone)) throw new Error('Expected iphone or samsung');
const [deviceName, osVersion, browserName] = devices[phone];
const { STAGING_URL, BROWSERSTACK_USERNAME, BROWSERSTACK_ACCESS_KEY, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT } = process.env;
if (!BROWSERSTACK_USERNAME || !BROWSERSTACK_ACCESS_KEY || (!offline && !/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(STAGING_URL)))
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
  if (!web || web === 'NATIVE_APP') throw new Error('Missing browser context');
  await command('/context', { name: 'NATIVE_APP' });
  try {
    const control = await command('/element', { using: 'accessibility id', value: 'Spusti tipkovnicu' });
    if (!control?.[elementKey]) throw new Error('Missing native control');
    await command('/element/' + encodeURIComponent(control[elementKey]) + '/click', {});
  } finally {
    await command('/context', { name: web });
  }
}
// Use native accessibility targets first. Safari's toolbar can offset web
// coordinates, and the menu can format dates differently from the HTML option.
async function nativeControls(run) {
  const web = await command('/context', undefined, 'GET');
  if (!web || web === 'NATIVE_APP') throw new Error('Missing Safari context');
  await command('/context', { name: 'NATIVE_APP' });
  try {
    const find = async (using, value) => (await command('/elements', { using, value }))[0]?.[elementKey];
    const click = id => command('/element/' + encodeURIComponent(id) + '/click', {});
    const named = label => find('accessibility id', label);
    const visible = predicate => find('-ios predicate string', 'visible == 1 AND (' + predicate + ')');
    const rect = id => command('/element/' + encodeURIComponent(id) + '/rect', undefined, 'GET');
    const windowRect = () => command('/window/rect', undefined, 'GET');
    const touch = ({ x, y }) => command('/actions', { actions: [{ type: 'pointer', id: 'lane',
      parameters: { pointerType: 'touch' }, actions: [
        { type: 'pointerMove', duration: 0, origin: 'viewport', x, y },
        { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 80 },
        { type: 'pointerUp', button: 0 },
      ],
    }] });
    return await run({ find, click, named, visible, rect, windowRect, touch });
  } finally {
    await command('/context', { name: web });
  }
}

async function tapAccessible(selector) {
  stage = 'locate accessible control';
  const label = await execute('return document.querySelector(arguments[0]).getAttribute("aria-label")', selector);
  const tapped = await nativeControls(async ({ named, click }) => {
    const id = label && await named(label);
    if (!id) return false;
    stage = 'native control tap';
    await click(id);
    return true;
  });
  if (!tapped) await actions.tap(selector);
  console.log('Control tap', tapped ? 'native' : 'web');
}

// A focused search field moves the visual viewport in Safari. Address the
// synthetic source and the actual form button by their visible iOS labels.
async function tapEditor(selector, action) {
  if (!action) return selector.includes('aria-label') ? tapAccessible(selector) : actions.tap(selector);
  stage = 'native citation ' + action;
  if (action === 'resume') {
    await sleep(600);
    const focused = await execute(`return document.activeElement?.matches('.ProseMirror[contenteditable="true"]') === true`);
    const target = await nativeControls(controls => resumeSafariWriting(controls, until, focused));
    console.log('Resume writing', target);
    return;
  }
  const predicate = action === 'source'
    ? 'type == "XCUIElementTypeButton" AND (label CONTAINS "Vrtlar (2022)" OR name CONTAINS "Vrtlar (2022)")'
    : 'type == "XCUIElementTypeButton" AND (label == "Umetni" OR name == "Umetni")';
  await sleep(500);
  const tapped = await nativeControls(async ({ visible, click }) => {
    const id = await visible(predicate);
    if (!id) return false;
    await click(id);
    return true;
  });
  console.log('Citation', action, tapped ? 'native' : 'web');
  if (!tapped) await actions.tap(selector);
}

// A WebDriver element click can leave the contenteditable focused without
// bringing back the IME after the citation dialog. Send a touch on the text.
async function tapAndroidEditor(selector) {
  if (!selector.endsWith(' p')) return actions.tap(selector);
  stage = 'touch Android paragraph';
  const origin = await until(() => execute(`
    const paragraph = document.querySelector(arguments[0]);
    return paragraph?.getClientRects().length ? paragraph : null;
  `, selector));
  await command('/actions', { actions: [{ type: 'pointer', id: 'finger',
    parameters: { pointerType: 'touch' }, actions: [
      { type: 'pointerMove', duration: 0, origin, x: 0, y: 0 },
      { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 80 },
      { type: 'pointerUp', button: 0 },
    ],
  }] });
}

// Chrome opens the HTML select in Android's native picker.
async function pickAndroidStyle(selector, label) {
  await actions.tap(selector);
  stage = 'Android paragraph style';
  await nativeControls(async ({ find, click }) => {
    const item = await until(() => find('-android uiautomator',
      'new UiSelector().text(' + JSON.stringify(label) + ')'), 12000);
    await click(item);
  });
}

async function pickOption(selector, label) {
  await tapAccessible(selector);
  stage = 'native paragraph style';
  await nativeControls(async ({ find, click, named }) => {
    const match = async () => {
      const item = await named(label);
      if (item) return { item };
      const wheel = await find('class name', 'XCUIElementTypePickerWheel');
      return wheel && { wheel };
    };
    const choice = await until(match, 12000).catch(async error => {
      // Only report control counts. Never dump a device's accessibility tree.
      for (const type of ['MenuItem', 'PickerWheel', 'PopUpButton', 'Cell', 'Button']) {
        const elements = await command('/elements', { using: 'class name', value: 'XCUIElementType' + type });
        console.log('Picker', type, elements.length);
      }
      throw error;
    });
    if (choice.item) {
      await click(choice.item);
    } else {
      await command('/element/' + encodeURIComponent(choice.wheel) + '/value', { text: label, value: [label] });
      const done = await named('Done') || await named('Gotovo');
      if (done) await click(done);
    }
  });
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
        await actions.tap(editorOnly ? '[data-student-dock] [data-dock="write"]' : '#dock [data-act="startWriting"]');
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
      projectName: 'Ductura', buildName: (teacherOnly ? 'Teacher ' : notificationsOnly ? 'Notifications ' : editorOnly ? 'Editor ' : replayOnly ? 'Replay ' : 'Staging ') + GITHUB_RUN_ID + '-' + GITHUB_RUN_ATTEMPT,
      sessionName: teacherOnly ? 'Teacher announcement iPhone' : notificationsOnly ? 'Student notifications iPhone' : editorOnly ? 'Student editor ' + deviceName : replayOnly ? 'Session replay iPhone' : 'Sample work ' + phone, video: true,
    },
  } } });
  if (!result.sessionId) throw new Error('Missing session');
  session = '/' + encodeURIComponent(result.sessionId);
  if (!offline) {
    stage = 'open sample';
    await command('/url', { url: STAGING_URL + '/aplikacija/ogledni-rad' });
    await exercise(actions);
  }
  if (phone === 'iphone' || editorOnly) {
    stage = 'prepare secure context';
    await command('/url', { url: 'https://example.com/' });
    const mark = step => { stage = step; };
    await loadReplay(execute, step => mark(editorOnly ? step.replace('replay', 'editor') : step));
    if (teacherOnly) {
      await checkTeacher({ ...actions, execute, until, mark,
        tapButton: async (selector, label) => {
          mark('teacher native ' + label);
          const hit = await nativeControls(async ({ visible, click }) => {
            const id = await visible('type == "XCUIElementTypeButton" AND label == "' + label + '"');
            if (!id) return false;
            await click(id);
            return true;
          });
          if (!hit) await actions.tap(selector);
          console.log('Teacher button', label, hit ? 'native' : 'web');
        },
        enter: async (selector, text) => {
          // The composer gives the title initial focus. A second tap during Safari's
          // keyboard animation may hit another element after the viewport moves.
          const focused = () => execute('return document.activeElement === document.querySelector(arguments[0])', selector);
          const title = selector.endsWith(' input');
          const field = title ? 'title' : 'body';
          mark('teacher check focus ' + field);
          if (!await focused()) {
            const hit = await nativeControls(async ({ visible, click }) => {
              const id = await visible(title ? 'type == "XCUIElementTypeTextField" AND label BEGINSWITH "Naslov"' : 'type == "XCUIElementTypeTextView" AND label BEGINSWITH "Tekst objave"');
              if (!id) return false;
              await click(id);
              return true;
            });
            if (!hit) await actions.tap(selector);
          }
          mark('teacher verify focus ' + field);
          await until(focused);
          mark('teacher enter ' + field);
          await command(await element(selector) + '/value', { text, value: [...text] });
        },
      });
    } else if (notificationsOnly) {
      await checkNotifications({ ...actions, execute, until });
    } else if (editorOnly) {
      if (phone === 'samsung') await execute(`
        const trace = window.__imeTrace = [];
        const record = kind => {
          if (trace.length >= 60) trace.shift();
          trace.push([kind, Math.round(performance.now()), innerWidth, innerHeight,
            visualViewport.height, !!document.activeElement?.matches('.ProseMirror'),
            !!document.querySelector('[data-writing-viewport]')]);
        };
        record(navigator.virtualKeyboard?.show ? 'supported' : 'unsupported');
        for (const name of ['orientationchange', 'resize', 'focusout', 'focusin', 'pointerdown'])
          window.addEventListener(name, () => record(name), true);
        visualViewport.addEventListener('resize', () => record('visual'));
        new MutationObserver(() => record(document.querySelector('[virtualkeyboardpolicy="manual"]')
          ? 'request' : 'reset')).observe(document.body, { subtree: true, attributes: true,
            attributeFilter: ['virtualkeyboardpolicy'] });
      `);
      await checkEditor({ ...actions, execute, until, stage: mark, choose: phone === 'iphone' ? pickOption : pickAndroidStyle,
        keyboardVisible: async (shown, phase = shown ? 'initial typing' : 'dismissal') => {
          if (phone === 'samsung') {
            mark('Android keyboard ' + phase);
            let visible;
            try {
              await until(async () => {
                visible = await command('/appium/device/is_keyboard_shown', undefined, 'GET');
                return visible === shown;
              }, 10000);
            } finally {
              const bounds = await execute('return [innerWidth, innerHeight, visualViewport.height, visualViewport.offsetTop]');
              console.log('Android keyboard', phase, visible === true ? 'shown' : visible === false ? 'hidden' : 'unknown', bounds);
            }
            return;
          }
          mark(shown ? 'show iOS keyboard' : 'hide iOS keyboard');
          await nativeControls(({ visible }) => until(async () =>
            Boolean(await visible('type == "XCUIElementTypeKeyboard"')) === shown, 10000));
        },
        tap: phone === 'iphone' ? tapEditor : tapAndroidEditor,
      });
    } else {
      stage = 'render replay';
      await checkReplay({ ...actions, execute, until,
        tap: replayTap({ execute, nativeControls, tap: tapAccessible, stage: mark }),
      });
    }
  }
  passed = true;
} catch (error) {
  let reason = 'driver error';
  if (/^HTTP \d{3}$/.test(error.message)) reason = error.message;
  else if (error.name === 'TimeoutError') reason = 'command timeout';
  else if (error.message === 'Timeout') reason = 'condition timeout';
  console.error('BrowserStack failed:', stage, reason);
  if (session) {
    await reportLoad();
    try {
      if (editorOnly && phone === 'samsung') console.log('Keyboard events', await execute('return window.__imeTrace || []'));
      if (editorOnly) console.log('Editor state', await execute(`
        const visible = s => !!document.querySelector(s)?.getClientRects().length;
        return { list: visible('form section[aria-label="Izvori za navod"]'), source: visible('form section[aria-label="Izvori za navod"] button'),
          submit: visible('form button[type="submit"]'), citation: visible('[data-citation]'),
          focused: document.activeElement?.matches('.ProseMirror'), landscape: innerWidth > innerHeight };
      `));
      else console.log('Replay state', await execute(`
        return {
          secure: window.isSecureContext, crypto: !!window.crypto?.subtle,
          styles: !!document.adoptedStyleSheets?.length,
          fixtureError: !!document.body?.dataset.error,
          mounted: !!document.querySelector('[data-rp-window]'),
          sessionFocused: !!document.activeElement?.matches('#rp-lanes button'),
          second: !!document.querySelector('#rp-lanes button:nth-child(2)[aria-current=step]'),
          playing: !!document.querySelector('[data-play][aria-pressed=true]')
        };`));
    } catch { console.log('Replay metrics unavailable'); }
  }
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
