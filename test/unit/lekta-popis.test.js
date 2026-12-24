// "Lekta ima, Ductura ne koristi" (DAN-1635): the list is read from the code, so it may not fall behind it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { neiskoristeni, pogreske, prikaz, razvrstaj, stanje, uvozi } from "../../scripts/lekta-popis.mjs";

const HOW = "run: node scripts/lekta-popis.mjs, and describe the module in packages/lekta/ductura/popis/opisi.json";

test("the list is current: every module described, no leftover description, POPIS.md as generated", () => {
  const s = stanje();
  assert.deepEqual(pogreske(s.opisi), []);
  assert.deepEqual(s.bezOpisa, [], HOW);
  assert.deepEqual(s.visak, [], `descriptions with no unused module; ${HOW}`);
  assert.equal(s.izvan.sha, s.pin, "izvan-paketa.json belongs to another Lekta commit: run with --lekta <path>");
  assert.equal(readFileSync("packages/lekta/ductura/popis/POPIS.md", "utf8"), s.tekst, HOW);
});

test("it reads imports, dynamic imports and workers, not comments nor types", () => {
  const kod = [
    "// the door into (src/history/*)",
    'import { a } from "./a";',
    "/* import b from './b' */",
    'import type { C } from "./c";',
    "const d = await import('./d.mjs');",
    "new Worker(new URL('./e.worker.ts', import.meta.url));",
    'export { f } from "./f.ts?raw";',
  ].join("\n");
  assert.deepEqual(uvozi(kod), ["./a", "./d.mjs", "./e.worker.ts", "./f.ts"]);
});

test("a module is used when the app reaches it, through a door or an export; a test does not count", () => {
  const root = mkdtempSync(path.join(tmpdir(), "lekta-popis-"));
  try {
    const put = (p, t) => {
      mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
      writeFileSync(path.join(root, p), t);
    };
    put("packages/lekta/package.json", JSON.stringify({ name: "@ductura/lekta", exports: { "./tools/*": "./src/tools/*.ts" } }));
    put("packages/lekta/ductura/vrata.mjs", "import '../src/a.ts';");
    put("packages/lekta/src/a.ts", "import './b';");
    for (const f of ["b", "samo-test", "nitko", "tools/t"]) put(`packages/lekta/src/${f}.ts`, "export {};");
    put("packages/app/src/x.mjs", 'import "../../lekta/ductura/vrata.mjs"; import "@ductura/lekta/tools/t";');
    put("packages/app/src/x.test.ts", 'import "../../lekta/src/samo-test.ts";');
    assert.deepEqual(neiskoristeni(root), ["src/nitko.ts", "src/samo-test.ts"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a new module, a stale description and an incomplete one are all reported", () => {
  const opisi = [{ moduli: ["src/ui/"], sto: "UI", razlog: "ne" }, { moduli: ["src/ui/x.ts", "src/stari.ts"], sto: "X", gdje: "g", korist: "velika", trud: "mali", zadatak: "DAN-1" }];
  const p = razvrstaj(["src/ui/x.ts", "src/ui/y.ts", "src/novi.ts"], opisi);
  assert.deepEqual(p.bezOpisa, ["src/novi.ts"]);
  assert.deepEqual(p.visak, ["src/stari.ts"]);
  assert.deepEqual(p.skupine.map((s) => s.nadeni.map((n) => n.modul)), [["src/ui/y.ts"], ["src/ui/x.ts"]]);
  assert.match(prikaz(p, "abc"), /## Bez opisa[\s\S]*src\/novi\.ts/);
  assert.deepEqual(pogreske(opisi), []);
  assert.equal(pogreske([{ moduli: ["src/a.ts"], sto: "A" }, { moduli: ["src/b.ts"], sto: "B", gdje: "g", korist: "ogromna", trud: "mali", zadatak: "DAN-1" }]).length, 2);
});
