// STG-SMOKE: which requests the staging smoke lets through. The smoke only
// reads: every request whose method can change state is aborted before it
// leaves the browser, except two writes:
// - signing in: the account button of the fake sign-in provider (a form POST
//   on the provider's own origin, never on the staging web origin);
// - signing out: POST /api/v1/auth/logout (auth.logout.post) on the staging
//   web origin itself, sent by the smoke at the end of each signed-in test so
//   no demo session outlives the run. The smoke does not follow its redirect
//   on to the provider's logout, so the provider's own logout form is aborted
//   like any other write.
//
// Some reads are a POST too: their ids go in the body so that they never land
// in a URL. Replay, its summary and the comment list are scoped to the student's selected work,
// since the same routes record openings when the caller is a teacher.
//
// Limit: the guard is a Playwright context route, which sees HTTP requests
// only. It does not see WebSocket frames (that would need routeWebSocket); the
// pages the smoke opens do not open a WebSocket today. A page that adds one
// (live sync, for example) is outside this guard until it is extended.

/** Methods that never change state on the server. */
export const SAFE_METHODS = Object.freeze(['GET', 'HEAD', 'OPTIONS']);

/** The provider's account form: POST /interaction/<uid>/login, without a query. */
const SIGN_IN_PATH = /^\/interaction\/[A-Za-z0-9_-]+\/login$/;

/** The web app's sign-out route (auth.logout.post), the one write on the staging web origin. */
export const LOGOUT_PATH = '/api/v1/auth/logout';
export const REPLAY_PATH = '/api/v1/evidence/replay';
const COMMENT_LIST_PATH = '/api/v1/comments/list';
const PROCESS_SUMMARY_PATH = '/api/v1/process-summary';

/**
 * Reads the server takes as a POST (Institution_server, "a reading, a check or a preview" in
 * server/contracts/request-key-coverage.ts): exact paths, on the staging web origin only.
 */
export const READ_POSTS = Object.freeze([
  '/api/v1/teacher/assignment-submissions',
  '/api/v1/teacher/assignment-submissions-v2',
]);

/**
 * True when the smoke may send this request.
 * @param {string} method HTTP method as the browser sends it
 * @param {string} url absolute URL of the request
 * @param {string} webOrigin origin of the staging web app
 * @param {string | null} [studentReplayDocumentId] demo student's selected work, only during their replay smoke
 * @param {string | null} [body] the captured request body, never reported
 */
export function requestAllowed(method, url, webOrigin, studentReplayDocumentId = null, body = null) {
  const verb = String(method).toUpperCase();
  if (SAFE_METHODS.includes(verb)) return true;
  if (verb !== 'POST') return false;
  let target;
  try {
    target = new URL(url);
  } catch {
    return false;
  }
  if (target.protocol !== 'https:' || target.search !== '') return false;
  if (target.origin === new URL(webOrigin).origin) {
    if (target.pathname === LOGOUT_PATH || READ_POSTS.includes(target.pathname)) return true;
    if (studentReplayDocumentId === null || !studentReplayDocumentId.trim() ||
        url !== webOrigin + target.pathname) return false;
    // The product sends a canonical one-field body. Never permit a thread mutation.
    if (target.pathname === COMMENT_LIST_PATH) {
      return body === JSON.stringify({ documentId: studentReplayDocumentId });
    }
    return (target.pathname === REPLAY_PATH || target.pathname === PROCESS_SUMMARY_PATH) &&
      namesReplayDocument(body, studentReplayDocumentId);
  }
  return SIGN_IN_PATH.test(target.pathname);
}

/** @param {string | null} body @param {string} documentId */
function namesReplayDocument(body, documentId) {
  if (body === null) return false;
  try {
    return JSON.parse(body)?.documentId === documentId;
  } catch {
    return false;
  }
}

/**
 * Only the path of a URL, with its origin named, never written: a report
 * carries neither the staging address nor the provider's, nor a query (the
 * sign-in callback holds `code` and `state`).
 * @param {string} url
 * @param {string} webOrigin origin of the staging web app
 */
export function safeLocation(url, webOrigin) {
  try {
    const { origin, pathname } = new URL(url);
    return `${origin === webOrigin ? '[staging]' : '[drugo podrijetlo]'}${pathname}`;
  } catch {
    return '(neispravan URL)';
  }
}

/**
 * The staging web origin from STAGING_URL (the secret): an https origin only,
 * exactly as GitHub masks it in the log (no path, no trailing slash), no
 * credentials, never the production domain ductura.org or one of its
 * subdomains.
 * @param {string | undefined} value
 */
export function stagingOrigin(value) {
  if (value === undefined || value.trim() === '') throw new Error('STAGING_URL nije zadan (tajna STAGING_URL).');
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('STAGING_URL nije ispravan URL.');
  }
  if (url.protocol !== 'https:') throw new Error('STAGING_URL mora biti https.');
  if (url.username !== '' || url.password !== '') throw new Error('STAGING_URL ne smije nositi vjerodajnice.');
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (host === 'ductura.org' || host.endsWith('.ductura.org')) throw new Error('STAGING_URL ne smije biti produkcijska domena.');
  if (value !== url.origin) throw new Error('STAGING_URL mora biti samo podrijetlo (shema https i host, bez razmaka, putanje i kose crte na kraju).');
  return url.origin;
}
