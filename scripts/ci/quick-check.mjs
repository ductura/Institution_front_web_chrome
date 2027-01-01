// Early feedback only. Never supplies a ci-ok marker.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { parseAllDocuments } from 'yaml';

export function check(file, source) {
  if (/\.ya?ml$/i.test(file)) {
    return parseAllDocuments(source).flatMap(doc => doc.errors.map(e => e.message));
  }
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
  return tree.parseDiagnostics.map(d => {
    const { line, character } = tree.getLineAndCharacterOfPosition(d.start ?? 0);
    return `${line + 1}:${character + 1} ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`;
  });
}

export function inputs(paths) {
  return paths.filter(f => /\.(?:[cm]?[jt]s|[jt]sx|ya?ml)$/i.test(f) && !f.startsWith('docs/snimke/'));
}

// Bounded preview: run changed app tests or their source file's sibling tests.
// Pass literal paths as arguments, never interpolate a filename into shell code.
export function nearbyTests(paths, exists = existsSync) {
  const found = new Set();
  for (const path of paths) {
    if (!/^packages\/app\/src\/[a-zA-Z0-9._/-]+\.tsx?$/.test(path)) continue;
    const stem = path.replace(/(?:\.test)?\.tsx?$/, '');
    for (const suffix of ['.test.ts', '.test.tsx', '.dom.test.ts']) {
      const file = stem + suffix;
      if (exists(file)) found.add('./' + file.slice('packages/app/'.length));
    }
  }
  return [...found].sort().slice(0, 4);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const paths = execFileSync('git', ['diff', '--name-only', '--no-renames', '--diff-filter=AMT',
    '-z', process.argv[2], 'HEAD', '--'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).split('\0');
  let checked = 0;
  for (const file of inputs(paths)) {
    if (!lstatSync(file).isFile()) continue;
    checked++;
    for (const message of check(file, readFileSync(file, 'utf8'))) {
      console.error(JSON.stringify({ file, message }));
      process.exitCode = 1;
    }
  }
  const tests = nearbyTests(paths);
  console.log(`Selected ${tests.length} nearby app test files for early feedback.`);
  if (tests.length && !process.exitCode) {
    execFileSync('pnpm', ['exec', 'vitest', 'run', '--bail=1', ...tests],
      { cwd: 'packages/app', stdio: 'inherit' });
  }
  console.log(`Syntax checked in ${checked} changed source and YAML files. Full CI is still required.`);
}
