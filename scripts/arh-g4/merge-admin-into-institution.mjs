// ARH-G4: moves packages/app/src/host/admin/* into packages/app/src/host/institution/* and rewrites
// every path that pointed at a moved file. Content is otherwise untouched. One-off: the commit that
// runs it also deletes this folder.
//
//   node scripts/arh-g4/merge-admin-into-institution.mjs          dry run: prints what would change
//   node scripts/arh-g4/merge-admin-into-institution.mjs --write  moves and rewrites
//
// Needs a tree with no uncommitted changes. Stops, before the first write, on a name collision.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const HOST = "packages/app/src/host";
const FROM = `${HOST}/admin`;
const TO = `${HOST}/institution`;
const SELF = "scripts/arh-g4/";
const write = process.argv.includes("--write");

const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
const fail = (message) => { console.error(message); process.exit(1); };

if (git("status", "--porcelain", "--untracked-files=no").trim()) fail("There are uncommitted changes.");
const files = git("ls-files", "-z").split("\0").filter(Boolean);
const tracked = new Set(files);
const moved = files.filter((file) => file.startsWith(`${FROM}/`));
if (!moved.length) fail(`Nothing left in ${FROM}.`);

/** Entries directly under host/admin: folders and, if any appear, loose files. */
const entries = [...new Set(moved.map((file) => file.slice(FROM.length + 1).split("/")[0]))].sort();
const taken = new Set(readdirSync(posix.join(ROOT, TO)));
const collisions = entries.filter((entry) => taken.has(entry));
if (collisions.length) fail(`Already present in ${TO}: ${collisions.join(", ")}`);

const relocate = (path) => (path === FROM || path.startsWith(`${FROM}/`) ? TO + path.slice(FROM.length) : path);
const folders = new Set(files.flatMap((file) => {
  const parts = file.split("/").slice(0, -1);
  return parts.map((_, index) => parts.slice(0, index + 1).join("/"));
}));
const SUFFIXES = ["", ".ts", ".tsx", ".js", ".mjs", ".css", ".json", "/index.ts", "/index.tsx"];
const exists = (path) => folders.has(path) || SUFFIXES.some((suffix) => tracked.has(path + suffix));

/** Relative specifiers and paths, resolved from the old place and written again from the new one. */
function relativePaths(text, file) {
  const oldDir = posix.dirname(file);
  const newDir = posix.dirname(relocate(file));
  return text.replace(/(["'`])(\.\.?\/[^"'`\n$?]*)\1/g, (whole, quote, path) => {
    const slash = path.endsWith("/") ? "/" : "";
    const target = posix.join(oldDir, path).replace(/\/$/, "");
    const next = relocate(target);
    if (!exists(target) || (next === target && oldDir === newDir)) return whole;
    const relative = posix.relative(newDir, next) || ".";
    const spelled = (relative.startsWith(".") ? relative : `./${relative}`) + slash;
    // A path that still leads there stays as written, except the detour from a moved file through ../../institution.
    const detour = oldDir !== newDir && next.startsWith(`${TO}/`);
    return !detour && posix.join(newDir, path) === posix.join(newDir, spelled) ? whole : `${quote}${spelled}${quote}`;
  });
}

const names = entries.map((entry) => entry.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
/** Paths written from the repository root, packages/app or src (comments, vitest.config.ts). */
const rooted = (text) => text.replace(new RegExp(`host/admin/(?=(?:${names})(?:[/"'\`\\s,).]|$))`, "g"), "host/institution/");
/** Tests name a file by its path under host/: the guards' lists, and checks of what a page imports. */
const guards = (text, file) => !file.startsWith("packages/app/") || !/\.test\.tsx?$/.test(file) ? text : text
  .replace(new RegExp(`(["'\`])admin/(?=(?:${names})/)`, "g"), "$1institution/")
  .replaceAll("/^(admin|institution\\/origin-thresholds)\\//", `/^institution\\/(${[...entries, "origin-thresholds"].sort().join("|")})\\//`);

const changes = new Map();
for (const file of files) {
  if (file.startsWith(SELF) || file.startsWith("docs/") || !/\.(tsx?|[cm]?js|css|json|ya?ml|md)$/.test(file)) continue;
  const before = readFileSync(posix.join(ROOT, file), "utf8");
  const after = guards(rooted(relativePaths(before, file)), file);
  if (after !== before) changes.set(file, after);
}

console.log(`${moved.length} files move, ${changes.size} files change their paths.`);
for (const file of changes.keys()) console.log(`  ${file}`);
if (!write) process.exit(0);

for (const [file, text] of changes) writeFileSync(posix.join(ROOT, file), text);
for (const entry of entries) git("mv", `${FROM}/${entry}`, `${TO}/${entry}`);
git("add", "--", ...[...changes.keys()].map(relocate));

const left = files.map(relocate).filter((file) => !file.startsWith("docs/") && !file.startsWith(SELF) && /\.(tsx?|[cm]?js)$/.test(file))
  .filter((file) => /host\/admin\b|["'`](?:\.\.?\/)+admin\//.test(readFileSync(posix.join(ROOT, file), "utf8")));
if (left.length) console.log(`Read by hand, still name host/admin:\n  ${left.join("\n  ")}`);
