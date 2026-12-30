// Passive Playwright reporter. Never change the result, even if metrics are unavailable.
import { appendFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

export function fileTimes(root, tests) {
  const sums = Object.create(null);
  for (const test of tests) {
    const file = relative(root, test.location.file);
    const duration = test.results.at(-1)?.duration ?? 0;
    sums[file] = (sums[file] ?? 0) + duration;
  }
  return sums;
}

export default class ImpactReporter {
  onBegin(config, suite) {
    this.suite = suite;
    this.root = config.rootDir;
  }

  onEnd() {
    // All outcomes including retries are available by the end of the run.
    if (!this.suite || !process.env.GITHUB_STEP_SUMMARY) return;
    try {
      if (process.env.MEASURE_APP === "true") {
        writeFileSync(join(process.env.RUNNER_TEMP, "app-times.json"), JSON.stringify(fileTimes(this.root, this.suite.allTests())));
      }
      const proposed = new Set(JSON.parse(process.env.IMPACT_FILES || "[]"));
      if (!proposed.size) return;
      const failures = this.suite.allTests().filter(t => t.outcome() === "unexpected");
      const misses = failures.filter(t => !proposed.has(relative(this.root, t.location.file)));
      appendFileSync(process.env.GITHUB_STEP_SUMMARY,
        "Procjena opsega · neuspješnih testova izvan prijedloga " + misses.length + " od " + failures.length + "\n");
      if (misses.length) console.warn("::warning::Impact selection would miss " + misses.length + " failing test(s)");
    } catch { console.warn("Impact comparison unavailable"); }
  }
}
