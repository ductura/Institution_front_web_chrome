// The pinned Playwright image supplies Chromium, Firefox and WebKit.
// Discover branded channels from the exact shard, never filter the test run.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function channels(report) {
  if (report.errors?.length) throw new Error('Playwright discovery failed');
  const projects = new Set();
  function visit(suite) {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        if (!test.projectName) throw new Error('Missing Playwright project');
        projects.add(test.projectName);
      }
    }
    for (const child of suite.suites ?? []) visit(child);
  }
  visit(report);
  if (!projects.size) throw new Error('Empty functional shard');
  const install = [];
  if (projects.has('chrome')) install.push('chrome');
  if (projects.has('edge')) install.push('msedge');
  return install;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const browsers = channels(JSON.parse(readFileSync(0, 'utf8')));
  console.log('Additional browsers:', browsers.join(', ') || 'none');
  if (browsers.length) {
    execFileSync('bash', ['scripts/ci/pw-install-deps.sh', '-', 'install', ...browsers], { stdio: 'inherit' });
  }
}
