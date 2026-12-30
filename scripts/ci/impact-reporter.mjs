// Passive Playwright reporter. Never change the result, even if metrics are unavailable.
import { appendFileSync } from "node:fs";
import { relative } from "node:path";

export default class ImpactReporter {
  onBegin(config, suite) {
    this.suite = suite;
    this.root = config.rootDir;
  }

  onEnd() {
    // All outcomes including retries are available by the end of the run.
    if (!this.suite || !process.env.GITHUB_STEP_SUMMARY) return;
    try {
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
