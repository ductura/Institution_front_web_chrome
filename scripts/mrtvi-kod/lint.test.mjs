import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { cssClasses, deadCssClasses, deadLocaleKeys, localeKeys, readsOf, walk } from "./lint.mjs";

function repo(files) {
  const root = mkdtempSync(join(tmpdir(), "mrtvi-kod-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

test("cssClasses reads classes outside :global() and local composes", () => {
  const { defined, composed } = cssClasses(`
    /* .inComment {} */
    .a, .b:hover > .c { composes: d e; }
    :global(.outside) .local { color: red; }
    @media (width > 1px) { .inMedia { content: ".notAClass"; } }
  `);
  assert.deepEqual([...defined].sort(), ["a", "b", "c", "inMedia", "local"]);
  assert.deepEqual([...composed].sort(), ["d", "e"]);
});

test("readsOf collects property and literal reads, and gives up on a computed read", () => {
  assert.deepEqual([...readsOf(`import s from "./x.module.css"; s.a; s?.b; s["c"]; s[\`d\`];`, "s")].sort(), ["a", "b", "c", "d"]);
  assert.equal(readsOf(`import s from "./x.module.css"; s[key];`, "s"), null);
  assert.equal(readsOf(`import s from "./x.module.css"; s[\`w\${n}\`];`, "s"), null);
  assert.equal(readsOf(`import s from "./x.module.css"; pass(s);`, "s"), null);
});

test("deadCssClasses finds an unread class, an unimported module (one only composed from is in use), and leaves a computed module alone", () => {
  const root = repo({
    "app/A.module.css": ".used {} .dead {} .viaComposes {}",
    "app/B.module.css": ".x { composes: viaComposes from './A.module.css'; }",
    "app/C.module.css": ".anything {}",
    "app/Orphan.module.css": ".o {}",
    "app/Base.module.css": ".base {} .unusedBase {}",
    "app/D.module.css": ".y { composes: base from './Base.module.css'; }",
    "app/Ignored.module.css": ".i {}",
    "app/A.tsx": `import s from "./A.module.css"; import b from "./B.module.css"; export const v = [s.used, b.x]; import d from "./D.module.css"; export const w = d.y;`,
    "app/C.tsx": `import c from "./C.module.css"; export const f = (k) => c[k];`,
  });
  try {
    const files = walk(root);
    const { findings, unprovable } = deadCssClasses(root, files, { scope: ["app/"], ignore: ["app/Ignored.module.css"] });
    assert.deepEqual(findings.map((f) => `${f.kind} ${f.file} ${f.name}`).sort(), [
      "css-class app/A.module.css dead",
      "css-class app/Base.module.css unusedBase",
      "css-file app/Orphan.module.css (no importer)",
    ]);
    assert.deepEqual(unprovable, [{ file: "app/C.module.css", by: "app/C.tsx" }]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("localeKeys lists nested key paths of the named object", () => {
  const keys = localeKeys(`const hr = { a: { b: "x", "c-d": "y" }, e: "z" } as const; export const other = { f: 1 };`, "hr");
  assert.deepEqual(keys.map((k) => k.path), ["a", "a.b", "a.c-d", "e"]);
});

test("deadLocaleKeys reports the topmost unnamed key and skips dynamic branches", () => {
  const root = repo({
    "locales/hr.ts": `const hr = { used: { title: "a", gone: "b" }, whole: { x: "c", y: "d" }, codes: { anyCode: "e" } } as const;`,
    "app/page.ts": `export const t = (m) => [m.used.title, m.codes];`,
  });
  try {
    const files = walk(root);
    const dead = deadLocaleKeys(root, files, { locale: "locales/hr.ts", variable: "hr", localesDir: "locales/", dynamic: ["codes"] });
    assert.deepEqual(dead.map((d) => d.name), ["used.gone", "whole"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
