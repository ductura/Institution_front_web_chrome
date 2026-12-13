// CI-PERF-BUDZET (scripts/ci/perf-budzet.mjs): a budgeted figure above its budget, missing or not a
// number fails the gate; new budgets are the median of at least five green runs plus the margin.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check, main, median, readBudget, thresholds, FORMAT } from "./perf-budzet.mjs";

const budget = (pragovi = { otvaranjeMs: 3000, unosP95Ms: 120 }) => ({ dodatak: 0.2, pragovi });
const measured = (medijan, extra = {}) => ({ format: FORMAT, medijan, sum: { otvaranjeMs: 0.05 }, usporenje: { unosMs: 0, otvaranjeMs: 0 }, ...extra });

test("within budget, also exactly at the budget, passes", () => {
  assert.equal(check(measured({ otvaranjeMs: 2500, unosP95Ms: 120 }), budget()).ok, true);
});

test("a figure above its budget fails and says by how much", () => {
  const result = check(measured({ otvaranjeMs: 2500, unosP95Ms: 150 }), budget());
  assert.equal(result.ok, false);
  assert.deepEqual(result.rows.find((r) => r.name === "unosP95Ms"), { name: "unosP95Ms", limit: 120, value: 150, ok: false, why: "prekoračeno za 25 %" });
});

test("a budgeted figure that is missing, negative or not a number fails", () => {
  for (const bad of [{ otvaranjeMs: 2500 }, { otvaranjeMs: 2500, unosP95Ms: null }, { otvaranjeMs: 2500, unosP95Ms: "100" }, { otvaranjeMs: 2500, unosP95Ms: -1 }, { otvaranjeMs: 2500, unosP95Ms: Number.NaN }]) {
    assert.equal(check(measured(bad), budget()).ok, false, JSON.stringify(bad));
  }
});

test("a figure without a budget is not gated", () => {
  assert.equal(check(measured({ otvaranjeMs: 1, unosP95Ms: 1, obradaP95Ms: 99999 }), budget()).ok, true);
});

test("a budget file without budgets, with a zero budget or a wrong margin is refused", () => {
  assert.throws(() => readBudget({ dodatak: 0.2, pragovi: {} }), /nijedan prag/);
  assert.throws(() => readBudget({ dodatak: 0.2 }), /nijedan prag/);
  assert.throws(() => readBudget(budget({ unosP95Ms: 0 })), /pozitivan/);
  assert.throws(() => readBudget({ dodatak: 2, pragovi: { a: 1 } }), /dodatak/);
});

test("a measurement of another format is refused", () => {
  assert.throws(() => check({ medijan: { otvaranjeMs: 1, unosP95Ms: 1 } }, budget()), /ductura-perf-budzet-v1/);
});

test("median of odd and even counts", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.throws(() => median([]));
});

test("new budgets: median of five runs plus 20 %, rounded up", () => {
  const runs = [100, 110, 90, 105, 300].map((v, i) => measured({ otvaranjeMs: v * 20, unosP95Ms: v }, { sha: { web: `sha${i}` } }));
  const next = thresholds(runs, budget());
  assert.deepEqual(next.pragovi, { otvaranjeMs: 2520, unosP95Ms: 126 });
  assert.equal(next.izvor.runova, 5);
  assert.deepEqual(next.izvor.izmjereno.unosP95Ms.vrijednosti, [100, 110, 90, 105, 300]);
  assert.equal(next.dodatak, 0.2);
});

test("new budgets need five runs and refuse a run with a deliberate slowdown", () => {
  const ok = measured({ otvaranjeMs: 2000, unosP95Ms: 100 });
  assert.throws(() => thresholds([ok, ok, ok, ok], budget()), /barem 5/);
  const slowed = measured({ otvaranjeMs: 2000, unosP95Ms: 100 }, { usporenje: { unosMs: 40, otvaranjeMs: 0 } });
  assert.throws(() => thresholds([ok, ok, ok, ok, slowed], budget()), /usporenjem/);
});

test("the command line exits 1 above the budget and 0 within it", () => {
  const dir = mkdtempSync(join(tmpdir(), "perf-budzet-"));
  const b = join(dir, "b.json");
  const fast = join(dir, "fast.json");
  const slow = join(dir, "slow.json");
  writeFileSync(b, JSON.stringify(budget()));
  writeFileSync(fast, JSON.stringify(measured({ otvaranjeMs: 2000, unosP95Ms: 100 })));
  writeFileSync(slow, JSON.stringify(measured({ otvaranjeMs: 2000, unosP95Ms: 170 }, { usporenje: { unosMs: 40, otvaranjeMs: 0 } })));
  const log = console.log;
  const out = [];
  console.log = (line) => out.push(String(line));
  try {
    assert.equal(main(["provjeri", fast, b]), 0);
    assert.equal(main(["provjeri", slow, b]), 1);
    assert.equal(main(["provjeri", fast]), 2);
  } finally {
    console.log = log;
  }
  assert.ok(out.some((line) => line.startsWith("::error file=e2e/sistem/perf-budzet.json::unosP95Ms: 170 ms, prag 120 ms")));
  assert.ok(out.some((line) => line.includes("Namjerno usporenje: unos 40 ms")));
});

test("the committed budget file is valid and gates the scaled open time and input p95", () => {
  const committed = JSON.parse(readFileSync(new URL("../../e2e/sistem/perf-budzet.json", import.meta.url), "utf8"));
  const limits = readBudget(committed);
  assert.deepEqual(Object.keys(limits).sort(), ["otvaranjeNormMs", "unosP95NormMs"]);
  assert.equal(committed.dodatak, 0.2);
});
