// LEKTA-D1-SINKRON-PIN (DAN-1626): the workflow that keeps packages/lekta on Lekta's newest tag.
// It only reads the public Lekta repository, uses no secret and no token, applies the tag with the
// repository's own script and keeps the change as an artifact after the package's guards ran; a guard that
// fails keeps the run red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const text = readFileSync(".github/workflows/lekta-sinkron.yml", "utf8");
const code = text.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
const runBlocks = [...code.matchAll(/^(\s*)run: \|\n((?:\1\s+.*\n?)+)|^\s*run: (.+)$/gm)].map((m) => m[2] ?? m[3]);

test("it uses no secret and no token", () => {
  assert.doesNotMatch(text, /secrets\.|GITHUB_TOKEN|github\.token|GH_TOKEN/);
});

test("it starts only on a schedule or by hand, never from a pull request", () => {
  assert.match(code, /^\s*schedule:/m);
  assert.match(code, /^\s*workflow_dispatch:/m);
  assert.doesNotMatch(code, /pull_request/);
});

test("it reads Lekta from its public repository", () => {
  assert.match(code, /git clone [^\n]*https:\/\/github\.com\/danielrisavi77-create\/Lekta\.git/);
});

test("it only reads: contents read, nothing writes, no job widens it", () => {
  assert.match(code, /^permissions:\n {2}contents: read\n/m);
  assert.equal(code.match(/permissions:/g).length, 1);
  assert.doesNotMatch(code, /:\s*["']?write\b|write-all|read-all/);
  assert.match(code, /actions\/checkout@\S+[^\n]*\n\s+with: \{ persist-credentials: false \}/);
});

test("it neither pushes nor opens a pull request", () => {
  assert.doesNotMatch(code, /git push|gh pr create|gh workflow run|git commit/);
});

/** The shell of a named step, exactly as the workflow runs it. */
const stepShell = (name) => {
  const at = text.indexOf(`name: ${name}\n`);
  assert.ok(at > 0, name);
  const lines = text.slice(at).split("\n");
  const from = lines.findIndex((l) => /^\s*run: \|$/.test(l)) + 1;
  const indent = lines[from].match(/^\s*/)[0];
  const to = lines.findIndex((l, i) => i >= from && l.trim() !== "" && !l.startsWith(indent));
  return lines.slice(from, to).map((l) => l.slice(indent.length)).join("\n");
};

/**
 * Runs the step "Pick the tag" against an invented Lekta with these tags; each tag's package.json has its `pkg`
 * version. `aside`: tags only on a branch that never reached master; `merged`: that branch was merged after them.
 * `after`: changes Lekta's clone; `remote`: another address of this repository. Without `pinned` the pin is Lekta's first commit.
 */
function pick(releases, { wanted = "", pinned = null, branches = [], aside = [], merged = false, master = true, annotated = false, after = () => {}, remote = null } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "lekta-oznaka-"));
  try {
    const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false", ...a], { cwd, encoding: "utf8" }).trim();
    const made = path.join(dir, "made"), lekta = path.join(dir, "lekta"), web = path.join(dir, "web"), origin = path.join(dir, "origin.git");
    for (const d of [made, path.join(web, "packages/lekta"), origin]) mkdirSync(d, { recursive: true });
    git(made, "init", "-q", "-b", "master");
    git(made, "commit", "-q", "--allow-empty", "-m", "start");
    const start = git(made, "rev-parse", "HEAD");
    git(origin, "init", "-q", "--bare");
    git(web, "init", "-q");
    git(web, "remote", "add", "origin", origin);
    const shas = {};
    const release = ([tag, pkg]) => {
      writeFileSync(path.join(made, "package.json"), JSON.stringify({ version: pkg }));
      git(made, "add", "package.json");
      git(made, "commit", "-q", "--allow-empty", "-m", tag);
      git(made, "tag", ...(annotated ? ["-a", "-m", tag] : []), tag);
      shas[tag] = git(made, "rev-parse", "HEAD");
    };
    releases.forEach(release);
    if (aside.length) {
      git(made, "checkout", "-q", "-b", "aside");
      aside.forEach(release);
      git(made, "checkout", "-q", "master");
      if (merged) git(made, "merge", "-q", "--no-ff", "-m", "merge", "aside");
    }
    git(made, "commit", "-q", "--allow-empty", "-m", "after the releases");
    if (!master) git(made, "branch", "-m", "master", "main");
    git(dir, "clone", "-q", made, lekta); // as the workflow does: every branch and tag
    after((...a) => git(lekta, ...a), { made, lekta, git });
    writeFileSync(path.join(web, "packages/lekta/LEKTA-PIN.json"), JSON.stringify({ sha: shas[pinned] ?? pinned ?? start }));
    git(web, "add", "packages");
    git(web, "commit", "-q", "-m", "pin");
    for (const b of branches) git(web, "push", "-q", "origin", `HEAD:refs/heads/${b}`);
    if (remote) git(web, "remote", "set-url", "origin", remote);
    const output = path.join(dir, "output");
    writeFileSync(output, "");
    const run = spawnSync("bash", ["-e", "-c", stepShell("Pick the tag")], { cwd: web, encoding: "utf8", env: { ...process.env, RUNNER_TEMP: dir, GITHUB_OUTPUT: output, WANTED: wanted } });
    return { status: run.status, log: run.stdout + run.stderr, out: Object.fromEntries(readFileSync(output, "utf8").split("\n").filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2))), shas };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a tag above package.json is taken: package.json is the floor, not the last tag", () => {
  const r = pick([["v2.2.2", "2.2.2"], ["v2.2.9", "2.2.2"], ["v2.2.26", "2.2.2"]], { pinned: "v2.2.9" });
  assert.equal(r.status, 0, r.log);
  assert.deepEqual(r.out, { go: "true", tag: "v2.2.26", sha: r.shas["v2.2.26"], branch: "claude/lekta-sinkron-v2.2.26" });
});

test("a tag equal to package.json is taken", () => {
  const r = pick([["v2.3.0", "2.3.0"]]);
  assert.equal(r.status, 0, r.log);
  assert.equal(r.out.tag, "v2.3.0");
});

test("a tag below package.json is refused, also where text order would let it through", () => {
  for (const [tag, pkg] of [["v2.2.1", "2.2.2"], ["v2.2.9", "2.2.10"], ["v2.9.9", "2.10.0"], ["v9.0.0", "10.0.0"]]) {
    const r = pick([[tag, pkg]]);
    assert.equal(r.status, 1, `${tag} / ${pkg}: ${r.log}`);
    assert.match(r.log, new RegExp(`${tag.replaceAll(".", "\\.")} is below Lekta's package\\.json`));
    assert.equal(r.out.go, undefined);
  }
});

test("a tag that is not vX.Y.Z and a package.json version that is not X.Y.Z are refused", () => {
  const tag = pick([["v2.2.3-beta", "2.2.2"]], { wanted: "v2.2.3-beta" });
  assert.equal(tag.status, 1);
  assert.match(tag.log, /is not vX\.Y\.Z/);
  for (const pkg of ["2.2.2-beta", "", undefined]) {
    const r = pick([["v2.2.3", pkg]]);
    assert.equal(r.status, 1, r.log);
    assert.match(r.log, /is not X\.Y\.Z/);
  }
});

test("a newer tag that is not on Lekta's master is left out, with a warning", () => {
  const r = pick([["v2.2.26", "2.2.2"]], { aside: [["v2.2.27", "2.2.2"]] });
  assert.equal(r.status, 0, r.log);
  assert.deepEqual([r.out.tag, r.out.sha], ["v2.2.26", r.shas["v2.2.26"]]);
  assert.match(r.log, /::warning::v2\.2\.27 is not on Lekta's master/);
  const none = pick([], { aside: [["v2.2.27", "2.2.2"]] });
  assert.deepEqual([none.status, none.out], [0, { go: "false" }], none.log);
  assert.match(none.log, /::warning::v2\.2\.27/);
});

test("a tag asked for by hand is refused when it is not on Lekta's master or does not exist", () => {
  const aside = pick([["v2.2.26", "2.2.2"]], { aside: [["v2.2.27", "2.2.2"]], wanted: "v2.2.27" });
  assert.equal(aside.status, 1, aside.log);
  assert.match(aside.log, /::error::v2\.2\.27 is not on Lekta's master/);
  const missing = pick([["v2.2.26", "2.2.2"]], { wanted: "v9.9.9" });
  assert.notEqual(missing.status, 0, missing.log);
  for (const r of [aside, missing]) assert.equal(r.out.go, undefined);
});

test("an annotated tag and an older tag of master are taken; a commit inside a merged branch is not", () => {
  const annotated = pick([["v2.2.26", "2.2.2"]], { annotated: true });
  assert.equal(annotated.out.sha, annotated.shas["v2.2.26"], annotated.log);
  assert.equal(pick([["v2.2.26", "2.2.2"], ["v2.2.27", "2.2.2"]], { wanted: "v2.2.26" }).out.tag, "v2.2.26");
  const inside = pick([["v2.2.26", "2.2.2"]], { aside: [["v2.2.27", "2.2.2"]], merged: true });
  assert.equal(inside.out.tag, "v2.2.26", inside.log);
});

test("the package never goes back, on the schedule or by hand", () => {
  const releases = [["v2.2.27", "2.2.2"], ["v2.2.28", "2.2.2"]];
  const gone = pick(releases, { pinned: "v2.2.28", after: (git) => git("tag", "-d", "v2.2.28") });
  const byHand = pick(releases, { pinned: "v2.2.28", wanted: "v2.2.27" });
  for (const r of [gone, byHand]) {
    assert.equal(r.status, 1, r.log);
    assert.match(r.log, /::error::v2\.2\.27 does not contain the pinned release/);
    assert.equal(r.out.go, undefined);
  }
  const unknown = pick(releases, { pinned: "0".repeat(40) });
  assert.equal(unknown.status, 1);
  assert.match(unknown.log, /cannot be compared/);
});

test("names that mean two things do not change the answer", () => {
  const twice = (git) => {
    git("update-ref", "refs/heads/v2.2.26", "refs/tags/v2.2.27"); // a branch named as the tag
    git("update-ref", "refs/tags/origin/master", "refs/tags/v2.2.27"); // a tag named as the remote branch
  };
  const r = pick([["v2.2.26", "2.2.2"]], { aside: [["v2.2.27", "9.9.9"]], after: twice });
  assert.deepEqual([r.out.tag, r.out.sha], ["v2.2.26", r.shas["v2.2.26"]], r.log);
  const branch = pick([["v2.2.26", "2.2.2"]], { wanted: "v2.2.30", after: (git) => git("update-ref", "refs/heads/v2.2.30", "HEAD") });
  assert.equal(branch.status, 1, branch.log);
  assert.match(branch.log, /Lekta has no tag v2\.2\.30/);
});

test("a clone that is not whole is an error, not a tag off master", () => {
  const shallow = (_, { made, lekta, git }) => {
    rmSync(lekta, { recursive: true });
    git(path.dirname(lekta), "clone", "-q", "--depth", "1", "--no-single-branch", `file://${made}`, lekta);
  };
  const r = pick([["v2.2.26", "2.2.2"]], { after: shallow });
  assert.equal(r.status, 1, r.log);
  assert.match(r.log, /was not read whole/);
  assert.equal(r.out.go, undefined);
});

test("a tag of another form is passed over, and a wrong one asked for is not repeated in the log", () => {
  assert.equal(pick([["v2.2.26", "2.2.2"], ["v2.3.0-beta", "2.2.2"]]).out.tag, "v2.2.26");
  const r = pick([["v2.2.26", "2.2.2"]], { wanted: "v2.2.26\n::warning::injected" });
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.log, /injected/);
});

test("branches that cannot be read are an error, not a missing branch", () => {
  const r = pick([["v2.2.26", "2.2.2"]], { remote: "/nonexistent/repository.git" });
  assert.equal(r.status, 1, r.log);
  assert.match(r.log, /branches of this repository cannot be read/);
  assert.equal(r.out.go, undefined);
});

test("it runs only from main", () => {
  assert.match(code, /^ {4}if: github\.ref == 'refs\/heads\/main'$/m);
});

test("nothing starts when the tag is already pinned or its branch exists", () => {
  const pinned = pick([["v2.2.26", "2.2.2"]], { pinned: "v2.2.26" });
  assert.deepEqual([pinned.status, pinned.out], [0, { go: "false" }], pinned.log);
  const branch = pick([["v2.2.26", "2.2.2"]], { branches: ["claude/lekta-sinkron-v2.2.26"] });
  assert.deepEqual([branch.status, branch.out], [0, { go: "false" }], branch.log);
});

test("the tag is applied with scripts/lekta-sinkron.mjs --primijeni", () => {
  assert.match(code, /node scripts\/lekta-sinkron\.mjs --lekta "\$RUNNER_TEMP\/lekta" --sha "\$SHA" --primijeni/);
});

test("Lekta's output is recorded from Lekta's own code of the tag, then every guard runs, then the patch is made", () => {
  const order = [
    '--sha "$SHA" --pristine packages/lekta/node_modules/.lekta-izvor',
    "LEKTA_IZVOR=node_modules/.lekta-izvor LEKTA_JEDNAKOST_SNIMI=1 pnpm exec vitest run ductura/jednakost.test.ts",
    "vitest run ductura/pin.test.ts ductura/uvozi.test.ts ductura/jednakost.test.ts",
    "vitest run no-direct-api.test.ts",
    "git diff --binary -- packages/lekta",
    "actions/upload-artifact@",
    "name: The guards decide the run",
  ].map((part) => code.indexOf(part));
  assert.ok(order.every((at) => at > 0), order.join(" "));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

/** Runs the guards' step with a stand-in pnpm that fails for the commands matching `failing`, then the last step. */
function guards(failing) {
  const dir = mkdtempSync(path.join(tmpdir(), "lekta-cuvari-"));
  try {
    for (const d of ["bin", "web/packages/lekta", "web/src/client"]) mkdirSync(path.join(dir, d), { recursive: true });
    writeFileSync(path.join(dir, "bin/pnpm"), `#!/usr/bin/env bash\necho "pnpm $*"\n[[ -n "$FAILING" && "$*" == *"$FAILING"* ]] && exit 1\nexit 0\n`, { mode: 0o755 });
    writeFileSync(path.join(dir, "bin/node"), "#!/usr/bin/env bash\nexit 0\n", { mode: 0o755 });
    const output = path.join(dir, "output");
    writeFileSync(output, "");
    const env = { ...process.env, PATH: `${path.join(dir, "bin")}:${process.env.PATH}`, RUNNER_TEMP: dir, GITHUB_OUTPUT: output, SHA: "x", FAILING: failing };
    const step = spawnSync("bash", ["-e", "-c", stepShell("The package's guards")], { cwd: path.join(dir, "web"), encoding: "utf8", env });
    const result = readFileSync(output, "utf8").trim().replace(/^result=/, "");
    const last = spawnSync("bash", ["-e", "-c", stepShell("The guards decide the run")], { encoding: "utf8", env: { ...process.env, GUARDS: result } });
    return { step: step.status, result, last: last.status, said: readFileSync(path.join(dir, "lekta-sinkron/cuvari.txt"), "utf8") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a guard that fails keeps the run red, and what every guard said stays with the patch", () => {
  const green = guards("");
  assert.deepEqual([green.step, green.result, green.last], [0, "pass", 0]);
  assert.equal(green.said.split("\n").filter((l) => l.startsWith("pnpm ")).length, 3);
  for (const failing of ["ductura/jednakost.test.ts", "ductura/pin.test.ts", "no-direct-api.test.ts"]) {
    const red = guards(failing);
    assert.deepEqual([red.step, red.result, red.last], [0, "fail", 1], failing);
    assert.equal(red.said.split("\n").filter((l) => l.startsWith("pnpm ")).length, 3);
  }
});

test("a run whose guards gave no result is red", () => {
  const last = spawnSync("bash", ["-e", "-c", stepShell("The guards decide the run")], { encoding: "utf8", env: { ...process.env, GUARDS: "" } });
  assert.equal(last.status, 1);
});

test("the artifact carries the patch, the commits it belongs to and the guards' result", () => {
  assert.match(code, /name: lekta-sinkron-\$\{\{ steps\.tag\.outputs\.tag \}\}/);
  assert.match(code, /echo "lekta=\$SHA"; echo "base=\$\(git rev-parse HEAD\)"/);
  assert.match(code, /echo "guards=\$GUARDS"/);
  assert.match(code, /if-no-files-found: error/);
  assert.match(code, /branch="claude\/lekta-sinkron-\$tag"/);
});

test("inputs and step outputs reach shell code only through env", () => {
  assert.ok(runBlocks.length > 0);
  for (const r of runBlocks) assert.doesNotMatch(r, /\$\{\{/, r);
});
