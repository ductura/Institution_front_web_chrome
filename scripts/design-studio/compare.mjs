// MAIN against NOVO on one page. MAIN is built from a clean origin/main and kept
// by SHA; NOVO is the working copy. Output: dist/compare, and dist/compare.json
// with the files that differ from the last published set.
//   node scripts/design-studio/compare.mjs            build and list what to publish
//   node scripts/design-studio/compare.mjs --mark     record that the list was published
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const out = resolve(root, "dist/compare");
const cache = resolve(root, "dist/compare-cache");
const published = resolve(cache, "published.json");
const listFile = resolve(root, "dist/compare.json");

if (process.argv.includes("--mark")) {
  writeFileSync(published, JSON.stringify(JSON.parse(readFileSync(listFile, "utf8")).hashes));
  process.exit(0);
}

const T = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e0";
const screens = [
  { label: "Studentski editor", screen: "/student/radni-prostor/[assignmentId]", path: "/student/radni-prostor/" + T + "1" },
  { label: "Kako je rad nastao", screen: "/student/radni-prostor/[assignmentId]/reprodukcija", path: "/student/radni-prostor/" + T + "1/reprodukcija" },
  { label: "Moji zadaci", screen: "/student/moji-zadaci", path: "/student/moji-zadaci" },
  { label: "Zadatak", screen: "/student/zadatak/[id]", path: "/student/zadatak/" + T + "1" },
  { label: "Predaja", screen: "/student/radni-prostor/[assignmentId]/predaja", path: "/student/radni-prostor/" + T + "1/predaja" },
];

const run = (cwd, command, args) => execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26,
  env: { ...process.env, RAYON_NUM_THREADS: "2" } }).trim();
const build = (source, target) => {
  rmSync(target, { recursive: true, force: true });
  run(source, process.execPath, ["scripts/design-studio/build.mjs", "--compare", "--screens", screens.map(s => s.screen).join(","), "--out", target]);
};

const started = Date.now();
run(root, "git", ["fetch", "-q", "origin", "main"]);
const main = run(root, "git", ["rev-parse", "origin/main"]);
// The preview harness is the same on both sides, so only product changes differ.
const harness = createHash("sha256");
for (const name of readdirSync(resolve(root, "scripts/design-studio"), { withFileTypes: true }).filter(e => e.isFile() && e.name !== "compare.mjs").map(e => e.name).sort()) {
  harness.update(readFileSync(resolve(root, "scripts/design-studio", name)));
}
const kept = resolve(cache, "main-" + main.slice(0, 12) + "-" + harness.update(JSON.stringify(screens)).digest("hex").slice(0, 8));
if (!existsSync(join(kept, "full.json"))) {
  const tree = resolve(tmpdir(), "ds-main-" + main.slice(0, 12));
  if (!existsSync(tree)) run(root, "git", ["worktree", "add", "--detach", "-f", tree, main]);
  cpSync(resolve(root, "scripts/design-studio"), resolve(tree, "scripts/design-studio"), { recursive: true });
  run(tree, "pnpm", ["install", "--frozen-lockfile", "--prefer-offline"]);
  build(tree, kept + ".part");
  renameSync(kept + ".part", kept);
  run(root, "git", ["worktree", "remove", "--force", tree]);
}
build(root, resolve(cache, "novo"));

rmSync(out, { recursive: true, force: true });
cpSync(kept, join(out, "main"), { recursive: true });
cpSync(resolve(cache, "novo"), join(out, "novo"), { recursive: true });
mkdirSync(join(out, "assets"));
const publicDir = resolve(root, "packages/app/public");
for (const name of readdirSync(publicDir).filter(n => n.startsWith("ikone"))) cpSync(join(publicDir, name), join(out, "assets", name));
cpSync(resolve(root, "scripts/design-studio/compare/index.html"), join(out, "index.html"));

// Fonts are most of the files. Every browser here takes woff2, so the older
// formats are dropped, and a font that is the same on both sides is sent once.
const full = side => join(out, side, "full");
for (const side of ["main", "novo"]) {
  for (const name of readdirSync(full(side))) {
    if (/\.(ttf|woff)$/.test(name) && existsSync(join(full(side), name.replace(/\.\w+$/, ".woff2")))) rmSync(join(full(side), name));
  }
}
const shared = readdirSync(full("main")).filter(name => name.endsWith(".woff2") && existsSync(join(full("novo"), name))
  && readFileSync(join(full("main"), name)).equals(readFileSync(join(full("novo"), name))));
mkdirSync(join(out, "assets/fonts"));
for (const name of shared) cpSync(join(full("main"), name), join(out, "assets/fonts", name));
for (const side of ["main", "novo"]) {
  const sheet = join(full(side), "style.css");
  let css = readFileSync(sheet, "utf8");
  for (const name of shared) {
    css = css.replaceAll("url(./" + name + ")", "url(../../assets/fonts/" + name + ")");
    rmSync(join(full(side), name));
  }
  writeFileSync(sheet, css);
}

const dirty = run(root, "git", ["status", "--porcelain", "--", "packages"]) !== "";
writeFileSync(join(out, "manifest.json"), JSON.stringify({
  main, novo: run(root, "git", ["rev-parse", "HEAD"]), dirty, updatedAt: new Date().toISOString(), screens,
  changes: JSON.parse(readFileSync(resolve(root, "scripts/design-studio/compare/changes.json"), "utf8")),
}));

const hashes = {};
let bytes = 0;
for (const entry of readdirSync(out, { recursive: true, withFileTypes: true }).filter(e => e.isFile())) {
  const path = join(entry.parentPath, entry.name);
  const data = readFileSync(path);
  bytes += data.length;
  hashes[relative(out, path).replaceAll("\\", "/")] = createHash("sha256").update(data).digest("hex");
}
const before = existsSync(published) ? JSON.parse(readFileSync(published, "utf8")) : {};
const files = Object.keys(hashes).filter(name => before[name] !== hashes[name]).sort().map(as => ({ as, path: join(out, as) }));
const remove = Object.keys(before).filter(name => !(name in hashes));
writeFileSync(listFile, JSON.stringify({ files, remove, hashes }));
console.log(JSON.stringify({ main: main.slice(0, 8), seconds: (Date.now() - started) / 1000, total: Object.keys(hashes).length,
  megabytes: +(bytes / 1e6).toFixed(1), changed: files.length, removed: remove.length }));
