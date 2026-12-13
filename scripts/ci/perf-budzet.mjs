#!/usr/bin/env node
// CI-PERF-BUDZET (Daniel 13. 12.): the speed budget as a gate of sistem.yml (and so of ci-ok).
// e2e/sistem/perf-budzet.sistem.ts measures on the real stack, three repetitions, and writes their
// median to test-results/sistem/perf-budzet.json. The budgets live in one file,
// e2e/sistem/perf-budzet.json. Description: docs/ci/perf-budzet.md.
//
//   node scripts/ci/perf-budzet.mjs provjeri <mjerenje.json> <proracun.json>
//     Exit 1 when a budgeted figure is above its budget, missing or not a number, or when the
//     budget file has no budget. Prints a Markdown table (for the step summary) and ::error lines.
//   node scripts/ci/perf-budzet.mjs pragovi <proracun.json> <mjerenje.json>...
//     New budgets from the measurements of green runs (at least MIN_RUNS): per budgeted figure
//     the median of the runs' medians plus the margin of the budget file (20 %), rounded up to
//     a whole ms. Prints the new budget file; it is committed by hand, in a PR, never by CI.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const FORMAT = "ductura-perf-budzet-v1";
export const MIN_RUNS = 5;

/** Median of numbers (an even count takes the mean of the middle two). */
export function median(values) {
  if (values.length === 0) throw new Error("median of no values");
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const isFigure = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;

/** Checks the shape of a budget file; returns its budgets { name: ms }. */
export function readBudget(budget) {
  const limits = budget?.pragovi;
  if (!limits || typeof limits !== "object" || Object.keys(limits).length === 0) throw new Error("proračun nema nijedan prag (pragovi)");
  for (const [name, limit] of Object.entries(limits)) {
    if (!isFigure(limit) || limit === 0) throw new Error(`prag ${name} nije pozitivan broj: ${JSON.stringify(limit)}`);
  }
  if (!isFigure(budget.dodatak) || budget.dodatak > 1) throw new Error(`dodatak mora biti broj od 0 do 1: ${JSON.stringify(budget.dodatak)}`);
  return limits;
}

/** The medians of one measurement file, after checking its format. */
export function readMeasurement(measurement) {
  if (measurement?.format !== FORMAT) throw new Error(`mjerenje nije ${FORMAT}`);
  if (!measurement.medijan || typeof measurement.medijan !== "object") throw new Error("mjerenje nema medijan");
  return measurement.medijan;
}

/**
 * Compares the measured medians with the budgets. Every budgeted figure must be measured and at
 * most its budget; a figure the budget does not name is only reported.
 */
export function check(measurement, budget) {
  const limits = readBudget(budget);
  const measured = readMeasurement(measurement);
  const rows = Object.entries(limits).map(([name, limit]) => {
    const value = measured[name];
    if (!isFigure(value)) return { name, limit, value: null, ok: false, why: "nije izmjereno" };
    return { name, limit, value, ok: value <= limit, why: value <= limit ? "" : `prekoračeno za ${Math.round((value / limit - 1) * 1000) / 10} %` };
  });
  return { ok: rows.every((r) => r.ok), rows };
}

/** New budgets: median over runs of each budgeted figure, plus the margin, rounded up. */
export function thresholds(measurements, budget) {
  const limits = readBudget(budget);
  if (measurements.length < MIN_RUNS) throw new Error(`za pragove treba barem ${MIN_RUNS} zelenih mjerenja, a ima ih ${measurements.length}`);
  const medians = measurements.map(readMeasurement);
  const sources = measurements.map((m) => ({ web: m.sha?.web ?? null, runUrl: m.runUrl ?? null }));
  const pragovi = {};
  const izmjereno = {};
  for (const name of Object.keys(limits)) {
    const values = medians.map((m, i) => {
      if (!isFigure(m[name])) throw new Error(`mjerenje ${i + 1} nema ${name}`);
      if (measurements[i].usporenje && (measurements[i].usporenje.unosMs > 0 || measurements[i].usporenje.otvaranjeMs > 0)) {
        throw new Error(`mjerenje ${i + 1} je s namjernim usporenjem i ne smije u pragove`);
      }
      return m[name];
    });
    izmjereno[name] = { vrijednosti: values, medijan: median(values) };
    pragovi[name] = Math.ceil(median(values) * (1 + budget.dodatak));
  }
  return { ...budget, pragovi, izvor: { ...(budget.izvor ?? {}), izracunato: new Date().toISOString(), runova: measurements.length, izmjereno, runovi: sources } };
}

/** The Markdown table of a check, for $GITHUB_STEP_SUMMARY. */
export function table(result, measurement) {
  const lines = ["### Proračun brzine (CI-PERF-BUDZET)", "", "| Mjera | Medijan (3 ponavljanja) | Prag | Šum | Ishod |", "|---|---:|---:|---:|---|"];
  for (const r of result.rows) {
    const noise = measurement?.sum?.[r.name];
    lines.push(`| ${r.name} | ${r.value ?? "—"} | ${r.limit} | ${isFigure(noise) ? `${Math.round(noise * 1000) / 10} %` : "—"} | ${r.ok ? "u proračunu" : `PAD: ${r.why}`} |`);
  }
  const slow = measurement?.usporenje;
  if (slow && (slow.unosMs > 0 || slow.otvaranjeMs > 0)) lines.push("", `Namjerno usporenje: unos ${slow.unosMs} ms po tipki, otvaranje ${slow.otvaranjeMs} ms.`);
  return lines.join("\n");
}

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

export function main(argv) {
  const [command, ...files] = argv;
  if (command === "provjeri" && files.length === 2) {
    const measurement = readJson(files[0]);
    const result = check(measurement, readJson(files[1]));
    console.log(table(result, measurement));
    for (const r of result.rows.filter((row) => !row.ok)) {
      console.log(`::error file=e2e/sistem/perf-budzet.json::${r.name}: ${r.value ?? "nije izmjereno"} ms, prag ${r.limit} ms (${r.why})`);
    }
    return result.ok ? 0 : 1;
  }
  if (command === "pragovi" && files.length >= 2) {
    const [budgetFile, ...measurementFiles] = files;
    console.log(JSON.stringify(thresholds(measurementFiles.map(readJson), readJson(budgetFile)), null, 2));
    return 0;
  }
  console.error("Uporaba: perf-budzet.mjs provjeri <mjerenje.json> <proracun.json> | pragovi <proracun.json> <mjerenje.json>...");
  return 2;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.log(`::error::CI-PERF-BUDZET: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
