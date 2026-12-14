import { setTimeout as sleep } from 'node:timers/promises';
import { exercise } from './browserstack-scenario.mjs';

const devices = {
  iphone: ['iPhone 15', '17', 'Safari'],
  samsung: ['Samsung Galaxy S23', '13.0', 'Chrome'],
};
const phone = process.argv[2];
if (!Object.hasOwn(devices, phone)) throw new Error('Expected iphone or samsung');
const [deviceName, osVersion, browserName] = devices[phone];
const { STAGING_URL, BROWSERSTACK_USERNAME, BROWSERSTACK_ACCESS_KEY, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT } = process.env;
if (!BROWSERSTACK_USERNAME || !BROWSERSTACK_ACCESS_KEY || !/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(STAGING_URL))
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
  if (!response.ok) throw new Error('HTTP ' + response.status);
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
        responseMs: Math.round(n?.responseStart ?? 0),
        domMs: Math.round(n?.domContentLoadedEventEnd ?? 0),
        elapsedMs: Math.round(performance.now()),
        scripts: scripts.length,
        scriptMs: scripts.length ? Math.round(Math.max(...scripts.map(r => r.responseEnd))
          - Math.min(...scripts.map(r => r.startTime))) : 0,
        hasEditor: !!editor, editable: !!editor?.isContentEditable,
        hasAlert: !!document.querySelector('[role="alert"]')
      };`);
    console.log(phone, 'load', JSON.stringify(metrics));
  } catch { console.log(phone, 'load metrics unavailable'); }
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
    stage = 'text input';
    await command(await element(selector) + '/value', { text, value: [...text] });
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
    'bstack:options': {
      deviceName, osVersion, realMobile: 'true', deviceOrientation: 'portrait',
      projectName: 'Ductura', buildName: 'Staging ' + GITHUB_RUN_ID + '-' + GITHUB_RUN_ATTEMPT,
      sessionName: 'Sample work ' + phone, video: true,
    },
  } } });
  if (!result.sessionId) throw new Error('Missing session');
  session = '/' + encodeURIComponent(result.sessionId);
  stage = 'open sample';
  await command('/url', { url: STAGING_URL + '/aplikacija/ogledni-rad' });
  await exercise(actions);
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
        arguments: { status: passed ? 'passed' : 'failed', reason: passed ? 'Sample work passed' : stage },
      }));
    } catch { console.error('Could not report result'); process.exitCode = 1; }
    try { await command('', undefined, 'DELETE'); }
    catch { console.error('Could not close device'); process.exitCode = 1; }
  }
}
