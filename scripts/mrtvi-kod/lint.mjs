// Dead code that knip cannot see: classes of CSS modules no importer reads, and keys of locales/ no source names.
// Both checks are conservative: a class read through a computed key (styles[x]) or a module object passed on
// whole makes its file unprovable, and a locale key counts as dead only when its own name appears nowhere in
// the source outside locales/. Unprovable files are reported apart, never as dead.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import ts from "typescript";

const SOURCE = /\.(?:[cm]?[jt]sx?)$/;
const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "dist", "out", "test-results", "playwright-report", "coverage"]);

export function walk(root, dir = root, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(root, full, out);
    else out.push(relative(root, full).split(sep).join("/"));
  }
  return out;
}

function stripCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""')
    .replace(/url\([^)]*\)/g, "url()");
}

/** The classes a CSS module defines, and the local classes its own `composes` reads. */
export function cssClasses(css) {
  const text = stripCss(css);
  const defined = new Set();
  const composed = new Set();
  for (const [, prelude] of text.matchAll(/([^{};]+)\{/g)) {
    const selector = prelude.trim();
    if (selector.startsWith("@")) continue;
    const local = selector.replace(/:global\((?:[^()]|\([^()]*\))*\)/g, "");
    for (const [, name] of local.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) defined.add(name);
  }
  for (const [, names, from] of text.matchAll(/composes\s*:\s*([^;]+?)(?:\s+from\s+([^;]+))?\s*;/g)) {
    if (from) continue;
    for (const name of names.trim().split(/\s+/)) composed.add(name);
  }
  return { defined, composed };
}

const IMPORT_CSS = /import\s+(?:(\w+)|\*\s+as\s+(\w+))\s+from\s+["']([^"']+\.module\.css)["']/g;

/** What one source file reads from one CSS module import: names, or `null` when it cannot be proved. */
export function readsOf(source, binding) {
  const used = new Set();
  const uses = new RegExp(`(?<![\\w.$])${binding}(?![\\w$])(\\s*\\??\\.\\s*([\\w$]+)|\\s*\\[\\s*(["'\`])([^"'\`]+)\\3\\s*\\]|\\s*\\[)?`, "g");
  let count = 0;
  for (const match of source.matchAll(uses)) {
    count += 1;
    if (count === 1 && /import\s+(?:\*\s+as\s+)?$/.test(source.slice(0, match.index))) continue;
    if (match[2]) used.add(match[2]);
    else if (match[4] && !match[4].includes("${")) used.add(match[4]);
    else return null;
  }
  return used;
}

/** Unused classes of the CSS modules under `scope` (repo-relative path prefixes), read by sources anywhere. */
export function deadCssClasses(root, files, { scope, ignore = [] }) {
  const inScope = (file) => scope.some((p) => file.startsWith(p)) && !ignore.some((p) => file.startsWith(p));
  const modules = files.filter((f) => f.endsWith(".module.css") && inScope(f));
  const reads = new Map(modules.map((m) => [m, new Set()]));
  const unprovable = new Map();
  const imported = new Set();
  for (const file of files) {
    if (!SOURCE.test(file)) continue;
    const source = readFileSync(join(root, file), "utf8");
    if (!source.includes(".module.css")) continue;
    for (const match of source.matchAll(IMPORT_CSS)) {
      const target = relative(root, resolve(root, dirname(file), match[3])).split(sep).join("/");
      if (!reads.has(target)) continue;
      imported.add(target);
      const used = readsOf(source, match[1] ?? match[2]);
      if (used === null) unprovable.set(target, file);
      else for (const name of used) reads.get(target).add(name);
    }
  }
  for (const file of files) {
    if (!file.endsWith(".css")) continue;
    const css = readFileSync(join(root, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const [, names, from] of css.matchAll(/composes\s*:\s*([^;]+?)\s+from\s+["']?([^"';\s]+)["']?\s*;/g)) {
      const target = relative(root, resolve(root, dirname(file), from)).split(sep).join("/");
      if (!reads.has(target)) continue;
      // A module another CSS file composes from is in use, even when no source imports it.
      imported.add(target);
      for (const name of names.trim().split(/\s+/)) reads.get(target).add(name);
    }
  }
  const findings = [];
  for (const module of modules) {
    if (unprovable.has(module)) continue;
    if (!imported.has(module)) {
      findings.push({ kind: "css-file", file: module, name: "(no importer)" });
      continue;
    }
    const { defined, composed } = cssClasses(readFileSync(join(root, module), "utf8"));
    for (const name of defined) {
      if (!reads.get(module).has(name) && !composed.has(name)) findings.push({ kind: "css-class", file: module, name });
    }
  }
  return { findings, unprovable: [...unprovable].map(([file, by]) => ({ file, by })) };
}

/** Every key path of the object literal bound to `variable` in a TypeScript file. */
export function localeKeys(text, variable) {
  const sourceFile = ts.createSourceFile("locale.ts", text, ts.ScriptTarget.Latest, true);
  let literal;
  const find = (node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(sourceFile) === variable && node.initializer) {
      let init = node.initializer;
      while (ts.isAsExpression(init) || ts.isSatisfiesExpression(init) || ts.isParenthesizedExpression(init)) init = init.expression;
      if (ts.isObjectLiteralExpression(init)) literal = init;
    }
    if (!literal) ts.forEachChild(node, find);
  };
  find(sourceFile);
  const keys = [];
  const visit = (object, path) => {
    for (const property of object.properties) {
      if (!ts.isPropertyAssignment(property) && !ts.isShorthandPropertyAssignment(property)) continue;
      const name = property.name.getText(sourceFile).replace(/^["']|["']$/g, "");
      const key = [...path, name];
      const init = ts.isPropertyAssignment(property) ? property.initializer : undefined;
      keys.push({ path: key.join("."), name, line: sourceFile.getLineAndCharacterOfPosition(property.getStart(sourceFile)).line + 1, branch: Boolean(init && ts.isObjectLiteralExpression(init)) });
      if (init && ts.isObjectLiteralExpression(init)) visit(init, key);
    }
  };
  if (literal) visit(literal, []);
  return keys;
}

/** Keys of `locale` (outside the `dynamic` branches, read by a computed key) whose own name no source outside `localesDir` mentions; only the topmost dead key of a branch. */
export function deadLocaleKeys(root, files, { locale, variable, localesDir, dynamic = [] }) {
  const keys = localeKeys(readFileSync(join(root, locale), "utf8"), variable)
    .filter((key) => !dynamic.some((branch) => key.path.startsWith(`${branch}.`)));
  const words = new Set();
  for (const file of files) {
    if (!SOURCE.test(file) || file.startsWith(localesDir)) continue;
    for (const [word] of readFileSync(join(root, file), "utf8").matchAll(/[A-Za-z_$][\w$]*/g)) words.add(word);
  }
  const dead = keys.filter((key) => !words.has(key.name));
  return dead
    .filter((key) => !dead.some((other) => other !== key && key.path.startsWith(`${other.path}.`)))
    .map((key) => ({ kind: "locale-key", file: locale, name: key.path, line: key.line }));
}
