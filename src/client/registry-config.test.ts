// Registry configuration for @ductura packages (DAN-752, DAN-965): both come
// from release tarballs on the public GitHub Releases of ductura/Institution_server, pinned
// by URL and integrity, so the install needs no token. No token or secret is in
// the repo, other versions are exact, and CI still passes the job token to the
// install step only (no persisted git credentials, no install scripts) and never
// writes packages.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (path: string): string => readFileSync(join(ROOT, path), "utf8");

function walk(dir: string, keep: (name: string) => boolean): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    if (name === "node_modules" || name === ".git") return [];
    const path = join(dir, name);
    return statSync(join(ROOT, path)).isDirectory() ? walk(path, keep) : keep(name) ? [relative(".", path).split(sep).join("/")] : [];
  });
}

const WORKFLOWS = walk(".github/workflows", (name) => /\.ya?ml$/.test(name));
const RELEASES = "https://github.com/ductura/Institution_server/releases/download/";
const VERSIONS: Record<string, string> = { "@ductura/contracts": "3.3.0", "@ductura/test-fakes": "5.0.0" };
const TARBALLS: Record<string, string> = {
  "@ductura/contracts": `${RELEASES}contracts-v3.3.0/ductura-contracts-3.3.0.tgz`,
  "@ductura/test-fakes": `${RELEASES}test-fakes-v5.0.0/ductura-test-fakes-5.0.0.tgz`,
};
const TOKEN_USE = /NODE_AUTH_TOKEN|GITHUB_TOKEN|github\.token|secrets\./;
const STAGING_SMOKE = ".github/workflows/staging-smoke.yml";
const STAGING_KEEP_WARM = ".github/workflows/staging-keep-warm.yml";
/**
 * WEB-CI-BRZINA: the job `changes` (contents: read, actions: read, nothing else) gives its read-only token to
 * one step, which runs scripts/ci/vec-zeleno.mjs to read the markers, runs and jobs of other CI runs. That step
 * installs nothing; only this exact line in it is set aside, and the test below holds the rest.
 */
const GREEN_STEP = "node scripts/ci/vec-zeleno.mjs";
const GREEN_TOKEN = "GH_TOKEN: ${{ github.token }}";
const MOBILE = ".github/workflows/browserstack.yml";
const MOBILE_ENV = [
  GREEN_TOKEN,
  "STAGING_URL: ${{ inputs.device != 'iphone-teacher' && inputs.device != 'iphone-notifications' && inputs.device != 'iphone-replay' && inputs.device != 'iphone-editor' && inputs.device != 'samsung-editor' && secrets.STAGING_URL || '' }}",
  "BROWSERSTACK_USERNAME: ${{ secrets.BROWSERSTACK_USERNAME }}",
  "BROWSERSTACK_ACCESS_KEY: ${{ secrets.BROWSERSTACK_ACCESS_KEY }}",
];
const PREVIEWS = ".github/workflows/mobile-previews.yml";
const PREVIEW_ENV = [
  "        env:",
  "          GH_TOKEN: ${{ github.token }}",
  "          VERCEL_TOKEN: ${{ secrets.VERCEL_TOKEN }}",
  "          TEAM: ${{ secrets.VERCEL_ORG_ID }}",
  "          PROJECT: ${{ secrets.VERCEL_PROJECT_ID }}",
  "        shell: bash",
].join("\n");
function withoutStagingAddress(file: string, text: string): string {
  if (file === PREVIEWS) return text.replace(PREVIEW_ENV, "");
  if (file === MOBILE) return MOBILE_ENV.reduce((rest, line) => rest.replace(line, ""), text);
  if (file === DEPLOY_STAGING) return DEPLOY_STAGING_ENV.reduce((rest, line) => rest.replaceAll(line, ""), text);
  return file === STAGING_SMOKE || file === STAGING_KEEP_WARM ? text.replace("STAGING_URL: ${{ secrets.STAGING_URL }}", "") : text;
}
/**
 * CD-STAGING-AUTO: the staging deploy installs nothing and checks out nothing;
 * its read-only job token (gate, server version and deploy) and the deploy secrets reach only
 * these exact env lines, counted in the test below.
 */
const DEPLOY_STAGING = ".github/workflows/deploy-staging.yml";
const DEPLOY_STAGING_ENV = [
  "GH_TOKEN: ${{ github.token }}",
  "STAGING_URL: ${{ secrets.STAGING_URL }}",
  "VERCEL_TOKEN: ${{ secrets.VERCEL_TOKEN }}",
  "VERCEL_ORG_ID: ${{ secrets.VERCEL_ORG_ID }}",
  "VERCEL_PROJECT_ID: ${{ secrets.VERCEL_PROJECT_ID }}",
];

/** Anything that looks like a credential or a place for one. */
export const SECRET = /_authToken|_auth\s*=|_password|\bgh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|\bnpm_[A-Za-z0-9]{30,}|\/\/npm\.pkg\.github\.com\/:/;

describe("registry configuration", () => {
  it("src/client/.npmrc only names the registry of the @ductura scope", () => {
    const lines = read("src/client/.npmrc").split("\n").map((l) => l.trim()).filter((l) => l !== "" && !l.startsWith("#"));
    expect(lines).toEqual(["@ductura:registry=https://npm.pkg.github.com"]);
  });

  it("no npmrc, yarnrc, package file or file under .github holds a token", () => {
    const files = [
      ...walk(".", (name) => /^(?:\.npmrc|\.yarnrc(?:\.yml)?|package\.json|pnpm-workspace\.yaml)$/.test(name)),
      ...walk(".github", () => true),
    ];
    expect(files).toContain("src/client/.npmrc");
    expect(files).toContain(".github/workflows/ci.yml");
    expect(files.filter((file) => SECRET.test(read(file)))).toEqual([]);
  });

  it("the client package runs no install script and has no pnpmfile", () => {
    const pkg = JSON.parse(read("src/client/package.json")) as { scripts?: Record<string, string> };
    expect(Object.keys(pkg.scripts ?? {}).sort()).toEqual(["test", "typecheck"]);
    expect(walk("src/client", (name) => /^\.?pnpmfile\.c?js$/.test(name))).toEqual([]);
  });

  it("no @ductura package resolves through GitHub Packages", () => {
    const lock = read("src/client/pnpm-lock.yaml");
    expect(lock).not.toContain("npm.pkg.github.com");
    const keys = new Set([...lock.matchAll(/^ {2}'?(@ductura\/[^:']+(?::[^']*)?)'?:$/gm)].map((m) => m[1]));
    expect([...keys].sort()).toEqual(Object.entries(TARBALLS).map(([name, url]) => `${name}@${url}`).sort());
    const tarballs = [...lock.matchAll(/tarball: ([^}\s]+)/g)].map((m) => m[1] ?? "");
    expect(tarballs).toHaveLength(2);
    for (const url of tarballs) expect(url.startsWith(RELEASES)).toBe(true);
  });

  it("the lockfile pins the release tarballs by integrity", () => {
    const lock = read("src/client/pnpm-lock.yaml");
    for (const [name, url] of Object.entries(TARBALLS)) {
      const u = url.replaceAll(".", "\\.");
      expect(lock).toMatch(new RegExp(`\\n {6}'${name}':\\n {8}specifier: ${u}\\n {8}version: ${u}\\n`));
      expect(lock).toMatch(new RegExp(`\\n {2}'${name}@${u}':\\n {4}resolution: \\{integrity: sha512-[A-Za-z0-9+/]{86}==, tarball: ${u}\\}\\n {4}version: ${VERSIONS[name]?.replaceAll(".", "\\.")}\\n`));
      expect(lock.split("\nsnapshots:\n")[1]).toMatch(new RegExp(`\\n {2}'${name}@${u}':`));
    }
  });

  it.each(Object.entries(TARBALLS))("%s: the release tag and the file name carry the pinned version", (name, url) => {
    const short = name.replace("@ductura/", "");
    const version = VERSIONS[name] ?? "";
    expect(url).toBe(`${RELEASES}${short}-v${version}/ductura-${short}-${version}.tgz`);
  });

  it("pins @ductura packages to the release tarball URLs and the others to exact versions", () => {
    const pkg = JSON.parse(read("src/client/package.json")) as Record<string, Record<string, string>>;
    expect(pkg.dependencies).toEqual({ "@ductura/contracts": TARBALLS["@ductura/contracts"] });
    expect(pkg.devDependencies?.["@ductura/test-fakes"]).toBe(TARBALLS["@ductura/test-fakes"]);
    const others = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const name of Object.keys(TARBALLS)) delete others[name];
    expect(Object.keys(others).length).toBeGreaterThan(0);
    for (const version of Object.values(others)) expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("every workflow names its permissions; none writes, and only the client job reads packages", () => {
    for (const file of WORKFLOWS) {
      const text = read(file);
      expect(text).toMatch(/^permissions:\n {2}contents: read\n/m);
      expect(text).not.toMatch(/:\s*["']?write\b|write-all|read-all/);
    }
    expect(WORKFLOWS.filter((file) => /packages:\s*["']?read/.test(read(file)))).toEqual([".github/workflows/ci.yml"]);
  });

  it("keeps the BrowserStack settings in the mobile step and the job token in the gate", () => {
    const [gate, mobile] = read(MOBILE).split("\n  mobile:\n");
    expect(gate).toContain(GREEN_TOKEN);
    expect(gate).not.toMatch(/secrets\./);
    expect(mobile).not.toContain(GREEN_TOKEN);
    expect(mobile).toContain(MOBILE_ENV.slice(1).join("\n          "));
    expect(mobile).toContain("persist-credentials: false");
  });

  it("the job token reaches the client install step only", () => {
    const ci = read(".github/workflows/ci.yml");
    const steps = ci.split(/\n(?=\s*- )/);
    const green = steps.filter((step) => step.includes(GREEN_STEP));
    expect(green).toHaveLength(1);
    const [greenStep = ""] = green;
    expect(greenStep.split(GREEN_TOKEN)).toHaveLength(2);
    expect(greenStep.replace(GREEN_TOKEN, "")).not.toMatch(TOKEN_USE);
    expect(greenStep).not.toMatch(/install|pnpm|npm|npx/);
    const changesJob = ci.slice(ci.indexOf("\n  changes:\n"), ci.indexOf("\n  build:\n"));
    expect(changesJob).toContain(greenStep);
    expect(changesJob).toMatch(/\n {4}permissions:\n {6}contents: read\n {6}actions: read\n {4}#/);
    const withToken = steps.filter((step) => step !== greenStep && TOKEN_USE.test(step));
    expect(withToken).toHaveLength(1);
    expect(withToken[0]).toMatch(/run: pnpm install --ignore-workspace --frozen-lockfile --ignore-scripts\n/);
    expect(withToken[0]).toMatch(/NODE_AUTH_TOKEN: \$\{\{ secrets\.GITHUB_TOKEN \}\}$/);
    for (const file of WORKFLOWS.filter((f) => f !== ".github/workflows/ci.yml")) expect(withoutStagingAddress(file, read(file))).not.toMatch(TOKEN_USE);
  });

  it("passes only the four preview credentials once, with no checkout or package installation", () => {
    const text = read(PREVIEWS);
    expect(text.split(PREVIEW_ENV)).toHaveLength(2);
    expect(text.replace(PREVIEW_ENV, "")).not.toMatch(TOKEN_USE);
    expect(text).not.toMatch(/^\s*-?\s*uses:|(?:pnpm|npm|pip) install|git checkout/m);
    expect(text).toContain("    environment: staging");
    expect(text).toContain("github.ref == 'refs/heads/main'");
  });

  it("the staging deploy's token and secrets sit only in its two steps' env, each line counted", () => {
    const text = read(DEPLOY_STAGING);
    const count = (line: string) => text.split(line).length - 1;
    expect(DEPLOY_STAGING_ENV.map(count)).toEqual([3, 2, 1, 1, 1]);
    expect(text.match(/secrets\.[A-Za-z_]+/g)?.sort()).toEqual([
      "secrets.STAGING_URL",
      "secrets.STAGING_URL",
      "secrets.VERCEL_ORG_ID",
      "secrets.VERCEL_PROJECT_ID",
      "secrets.VERCEL_TOKEN",
    ]);
    expect(text).not.toMatch(/^\s*-?\s*uses:|pnpm install|NODE_AUTH_TOKEN|GITHUB_TOKEN/m);
    expect(text).toMatch(/\n {6}- name: Gate\n {8}id: gate\n {8}shell: bash\n {8}env:\n {10}GH_TOKEN: \$\{\{ github\.token \}\}\n/);
    expect(text).toMatch(/\n {6}- name: Server version\n {8}id: server\n {8}shell: bash\n {8}env:\n {10}GH_TOKEN: \$\{\{ github\.token \}\}\n/);
    expect(text).toMatch(/\n {6}- name: Deploy\n {8}shell: bash\n {8}env:\n {10}GH_TOKEN: \$\{\{ github\.token \}\}\n/);
  });

  // STG-SMOKE: the staging smoke reads the staging address, not a credential,
  // from the secret STAGING_URL so the public log masks it. Only that one
  // expression, only in that workflow, only as the Smoke step's env, is set
  // aside; any other secret or token there still fails above.
  it("the staging smoke's one secret is the staging address, in its Smoke step's env", () => {
    const text = read(STAGING_SMOKE);
    expect(text.match(/secrets\.[A-Za-z_]+/g)).toEqual(["secrets.STAGING_URL"]);
    expect(text).toMatch(/\n {6}- name: Smoke\n {8}env:\n {10}STAGING_URL: \$\{\{ secrets\.STAGING_URL \}\}\n {8}run: /);
  });

  // STG-TOPLO: the staging keep-warm reads the same address the same way; only that one expression, only as
  // its Ping step's env, is set aside, and any other secret or token there still fails above.
  it("the staging keep-warm's one secret is the staging address, in its Ping step's env", () => {
    const text = read(STAGING_KEEP_WARM);
    expect(text.match(/secrets\.[A-Za-z_]+/g)).toEqual(["secrets.STAGING_URL"]);
    expect(text).toMatch(/\n {6}- name: Ping\n {8}env:\n {10}STAGING_URL: \$\{\{ secrets\.STAGING_URL \}\}\n {8}run: /);
  });

  // ZEL-CI-RED: the client checks run in the part `checks` of the job ui,
  // which holds the packages: read token; none of its parts keeps credentials.
  it("the job that installs the client keeps no git credentials after checkout", () => {
    const ui = read(".github/workflows/ci.yml").split(/\n {2}ui:\n/)[1]?.split(/\n {2}[a-z-]+:\n/)[0] ?? "";
    expect(ui).toMatch(/packages: read\n/);
    expect(ui).toMatch(/- uses: actions\/checkout@[0-9a-f]{40}( # v[0-9.]+)?\n {8}with: \{ persist-credentials: false \}\n/);
  });
});
