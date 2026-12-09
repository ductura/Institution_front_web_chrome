// SIG-CSP-WEB: after `pnpm run build`, checks that the page middleware (src/middleware.ts) is in the
// build of packages/app and that its compiled matchers reach the pages, the bare base included, and
// skip what has a policy of its own. A build without the middleware fails CI here.
//
// Usage: node scripts/ci/middleware-manifest.mjs [path/to/middleware-manifest.json]
// Prints only the verdict and the failing paths, never the manifest (it carries build env values).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const DEFAULT_MANIFEST = 'packages/app/.next/server/middleware-manifest.json';

export const REACHED = ['/aplikacija', '/aplikacija/', '/aplikacija/prijava', '/aplikacija/rad/1', '/aplikacija/nema-ovlasti'];
export const SKIPPED = ['/aplikacija/api/v1/me', '/aplikacija/_next/static/chunks/a.js', '/aplikacija/favicon.ico', '/aplikacija/code-run/frame.html'];

/** Problems with a parsed manifest; an empty list means the middleware is built and reaches the right paths. */
export function problemsOf(manifest) {
  const entries = Object.values(manifest?.middleware ?? {});
  if (entries.length === 0) return ['no middleware in the build manifest'];
  const regexps = entries.flatMap((entry) => (entry?.matchers ?? []).map((m) => m?.regexp)).filter((r) => typeof r === 'string');
  if (regexps.length === 0) return ['the middleware has no matchers'];
  const compiled = regexps.map((r) => new RegExp(r));
  const reaches = (path) => compiled.some((re) => re.test(path));
  return [
    ...REACHED.filter((path) => !reaches(path)).map((path) => `the middleware does not reach ${path}`),
    ...SKIPPED.filter((path) => reaches(path)).map((path) => `the middleware reaches ${path}, which has a policy of its own`),
  ];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = process.argv[2] ?? DEFAULT_MANIFEST;
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    console.error(`middleware-manifest: cannot read ${file}`);
    process.exit(1);
  }
  const problems = problemsOf(manifest);
  for (const problem of problems) console.error(`middleware-manifest: ${problem}`);
  if (problems.length > 0) process.exit(1);
  console.log('middleware-manifest: ok');
}
