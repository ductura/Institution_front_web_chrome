// Advisory only. Never feed an impact subset to ci-ok or the tree reuse marker.
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TIMINGS, listFiles } from "./pw-shard-plan.mjs";

const features = [
  ["student", /^(src\/components\/student\/(MyAssignments|StudentHome|my-assignments-read|AssignmentNotice)|packages\/app\/src\/host\/student\/home\/)/, /^(student-|mentorstvo-zadaci|phase13-student)/],
  ["teacher", /^src\/components\/teacher\/(TeacherComments\.|comments\/|comment-place\.|selection\.)/, /^(teacher-|nastavnik-|brojac-komentara|editor-|student-)/],
  ["editor", /^(packages\/editor-core\/src\/|src\/components\/editor\/|packages\/app\/src\/host\/editor\/)/, /^(editor-|student-|teacher-|mentor|replay|offline)/],
];

export function impact(paths, files, timings) {
  const full = { groups: ["full"], selected: files };
  if (!paths.length) return full;
  const groups = new Set();
  const picked = new Set();
  for (const path of paths) {
    if (path.startsWith("packages/app/") && files.includes(path.slice(13))) {
      groups.add("spec");
      picked.add(path.slice(13));
      continue;
    }
    const match = features.find(([, pattern]) => pattern.test(path));
    if (!match) return full;
    const [name, , tests] = match;
    const relevant = files.filter(f => tests.test(f.split("/").at(-1)));
    if (!relevant.length) return full;
    groups.add(name);
    relevant.forEach(f => picked.add(f));
  }
  // Also exercise unmeasured specs and shared accessibility checks.
  return { groups: [...groups], selected: files.filter(f =>
    picked.has(f) || !Object.hasOwn(timings, f) || f.startsWith("e2e/a11y/")) };
}

export function matrix(busy) {
  const count = busy ? 12 : 16;
  return Array.from({ length: count }, (_, i) => (i + 1) + "/" + count);
}

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }).split("\0").filter(Boolean);
}

function main(base) {
  const env = process.env;
  const ci = !!env.GITHUB_OUTPUT;
  const busy = Number(env.QUEUE_SECONDS) >= 60 && env.REGULAR_PR === "true";
  const shards = matrix(busy);
  if (ci) appendFileSync(env.GITHUB_OUTPUT, "shards=" + JSON.stringify(shards) + "\n");
  let paths = [];
  if (base && /^[a-f0-9]{40}$/.test(base)) {
    try {
      paths = git("diff", "--no-renames", "--name-only", "-z", base, ...(ci ? ["HEAD"] : []), "--");
      if (!ci) paths.push(...git("ls-files", "-o", "--exclude-standard", "-z"));
    } catch { paths = []; }
  }
  const files = ci ? git("ls-files", "-z", "packages/app/e2e", "packages/app/tests/mobile")
    .filter(f => f.endsWith(".spec.ts") && !f.includes("/reference-report/")).map(f => f.slice(13)) : listFiles();
  const { groups, selected } = impact(paths, files, JSON.parse(readFileSync(TIMINGS, "utf8")));
  if (!ci) {
    if (!selected.length) throw new Error("Empty Playwright list");
    process.stdout.write(selected.join("\n") + "\n");
    return;
  }
  if (!groups.includes("full")) appendFileSync(env.GITHUB_OUTPUT, "preview=" + JSON.stringify(selected) + "\n");
  appendFileSync(env.GITHUB_STEP_SUMMARY,
    "### Procjena opsega app testova\n\n" + groups.join(", ") + " · " + selected.length + "/" + files.length +
    " datoteka. Procjena ne isključuje testove. Puna matrica ima " + shards.length + " grupa kad je app potreban.\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv[2]);
