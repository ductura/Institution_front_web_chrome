// STG-SMOKE: which requests the staging smoke lets through. The smoke only
// reads: every request whose method can change state is aborted before it
// leaves the browser, except the one write that signing in needs, the account
// button of the fake sign-in provider (a form POST on the provider's own
// origin, never on the staging web origin). Sign-out is not part of the smoke,
// so it has no entry here.

/** Methods that never change state on the server. */
export const SAFE_METHODS = Object.freeze(['GET', 'HEAD', 'OPTIONS']);

/** The provider's account form: POST /interaction/<uid>/login, without a query. */
const SIGN_IN_PATH = /^\/interaction\/[A-Za-z0-9_-]+\/login$/;

/**
 * True when the smoke may send this request.
 * @param {string} method HTTP method as the browser sends it
 * @param {string} url absolute URL of the request
 * @param {string} webOrigin origin of the staging web app
 */
export function requestAllowed(method, url, webOrigin) {
  const verb = String(method).toUpperCase();
  if (SAFE_METHODS.includes(verb)) return true;
  if (verb !== 'POST') return false;
  let target;
  try {
    target = new URL(url);
  } catch {
    return false;
  }
  return (
    target.protocol === 'https:' &&
    target.origin !== new URL(webOrigin).origin &&
    target.search === '' &&
    SIGN_IN_PATH.test(target.pathname)
  );
}

/**
 * Only origin and path of a URL, so a report never carries a query
 * (the sign-in callback holds `code` and `state`).
 * @param {string} url
 */
export function safeLocation(url) {
  try {
    const { origin, pathname } = new URL(url);
    return `${origin}${pathname}`;
  } catch {
    return '(neispravan URL)';
  }
}

/**
 * The staging web origin from STAGING_URL: https only, no credentials, never
 * the production domain ductura.org or one of its subdomains.
 * @param {string | undefined} value
 */
export function stagingOrigin(value) {
  if (value === undefined || value.trim() === '') throw new Error('STAGING_URL nije zadan (input staging_url ili repo varijabla STAGING_URL).');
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
  return url.origin;
}
