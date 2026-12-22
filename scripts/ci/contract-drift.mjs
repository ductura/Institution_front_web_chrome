// ARH-G1: the job contract-drift of .github/workflows/ci.yml.
// MODE=strict|warn node scripts/ci/contract-drift.mjs
//
// Downloads openapi/v1.json of Institution_server main (three attempts) and
// compares the web's contract extract with it (scripts/server-contract-diff.mjs).
// The server moves without this repository, so a break is not always the fault
// of the change being checked. The step paths of the job changes decides:
//   strict  a push, a schedule, a run by hand, a train (vlak/* or
//           claude/arh-vlak-*), a pull request that touches the contract or
//           this check: a break fails the job, and so does a spec that cannot
//           be downloaded or compared;
//   warn    any other pull request: the same is printed as a warning on the
//           run, and the job passes.
// Only the literal "warn" is lenient; an unset or unknown MODE is strict.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { EXTRACT, FIX, compare, referencedOperationIds, report } from "../server-contract-diff.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
export const SPEC_URL = "https://raw.githubusercontent.com/ductura/Institution_server/main/openapi/v1.json";
/** Waits before the second and the third attempt, in milliseconds. */
export const PAUSES = [5_000, 20_000];
const TIMEOUT = 30_000;

/** The server's spec; throws with every attempt's reason when none succeeds. */
export async function download({ fetch = globalThis.fetch, sleep = (ms) => new Promise((done) => setTimeout(done, ms)), url = SPEC_URL } = {}) {
  const reasons = [];
  for (let attempt = 0; attempt <= PAUSES.length; attempt++) {
    if (attempt > 0) await sleep(PAUSES[attempt - 1]);
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const spec = JSON.parse(await response.text());
      // An answer without operations is not the spec; comparing it would call every operation missing.
      if (Object.keys(spec?.paths ?? {}).length === 0) throw new Error("the answer has no paths");
      return spec;
    } catch (error) {
      reasons.push(`attempt ${attempt + 1}: ${error.message}${error.cause?.code ? ` ${error.cause.code}` : ""}`);
    }
  }
  throw new Error(`could not download ${url} (${reasons.join("; ")})`);
}

/** A GitHub annotation; the message keeps its lines. */
export function annotation(level, title, message) {
  return `::${level} title=${title}::${message.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A")}`;
}

/** Runs the check in a mode; returns the exit code and the lines to print. */
export async function check({ mode, load = download, extract, referencedIds }) {
  const strict = mode !== "warn";
  const level = strict ? "error" : "warning";
  const lines = [`contract-drift: mode ${strict ? "strict" : "warn"}`];
  const code = strict ? 1 : 0;
  try {
    const spec = await load();
    const web = extract();
    const result = compare(web, spec, referencedIds());
    lines.push(...report(result, { serverVersion: spec.info?.version, extractSize: Object.keys(web).length }));
    if (result.fail.length === 0) return { code: 0, lines };
    const names = result.fail.map(({ id, reason }) => `${id}: ${reason}`);
    const why = strict ? [] : ["This pull request does not touch the contract, so it is not stopped. The next train and push to main will be."];
    lines.push(annotation(level, "Web contract differs from the server", [...names, ...why, `Fix: ${FIX}`].join("\n")));
  } catch (error) {
    lines.push(annotation(level, "Web contract not checked", `The check against the server did not finish: ${error.message}`));
  }
  return { code, lines };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { code, lines } = await check({
    mode: process.env.MODE,
    extract: () => JSON.parse(readFileSync(join(ROOT, EXTRACT), "utf8")),
    referencedIds: () => referencedOperationIds(),
  });
  for (const line of lines) console.log(line);
  process.exitCode = code;
}
