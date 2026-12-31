import assert from "node:assert/strict";
import { test } from "node:test";

import { moduleName, report, sourceBytes } from "./lib.mjs";

test("bytes go to the source that claims them, the rest is left unclaimed", () => {
  // "ab;cdef": column 0 → source 0, column 3 → source 1.
  const map = { sources: ["turbopack:///[project]/packages/x/a.ts", "turbopack:///[project]/node_modules/@s/p/i.js"], mappings: "AAAA,GCAA" };
  assert.deepEqual(Object.fromEntries(sourceBytes("ab;cdef", map)), { "packages/x/a.ts": 3, "@s/p": 4 });
});

test("a map in sections is read from where each section begins", () => {
  const section = (line, source) => ({ offset: { line, column: 0 }, map: { sources: [source], mappings: "AAAA" } });
  const map = { sections: [section(0, "a.ts"), section(1, "b.ts")] };
  assert.deepEqual(Object.fromEntries(sourceBytes("aa\nbbb", map)), { "a.ts": 2, "b.ts": 3, "(bez izvora)": 1 });
});

test("sections on one line do not count each other's bytes", () => {
  const section = (column, source) => ({ offset: { line: 0, column }, map: { sources: [source], mappings: "AAAA" } });
  assert.deepEqual(Object.fromEntries(sourceBytes("aabbb", { sections: [section(0, "a.ts"), section(2, "b.ts")] })), { "a.ts": 2, "b.ts": 3 });
});

test("a package inside a package is named by the inner one", () => {
  assert.equal(moduleName("turbopack:///[project]/node_modules/.pnpm/katex@1/node_modules/katex/dist/katex.mjs"), "katex");
});

test("the report names the largest and what changed against the base", () => {
  const { largest, changed, total, difference } = report({ a: 5000, b: 100 }, { a: 2000, c: 4000 }, 1);
  assert.deepEqual(largest, [["a", 5000]]);
  assert.deepEqual(changed, [["c", -4000], ["a", 3000]]);
  assert.equal(total, 5100);
  assert.equal(difference, -900);
});
