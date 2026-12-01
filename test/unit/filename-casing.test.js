import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";

// Two tracked files in one folder whose names differ only in letter case
// break `next build` on Windows/macOS (TS1149/TS1261) and can make a module
// import itself. Names are compared without the extension as well, because
// `Milestones.tsx` and `milestones.ts` resolve to the same import specifier.
export function casingCollisions(files) {
  const groups = new Map();
  for (const file of files) {
    const dir = path.posix.dirname(file);
    const ext = path.posix.extname(file);
    const key = `${dir}/${path.posix.basename(file, ext).toLowerCase()}`;
    const list = groups.get(key) ?? [];
    list.push(file);
    groups.set(key, list);
  }
  return [...groups.values()].filter((list) => {
    if (list.length < 2) return false;
    const lowered = new Set(list.map((f) => f.toLowerCase()));
    const stems = new Set(list.map((f) => path.posix.basename(f, path.posix.extname(f))));
    return lowered.size < list.length || stems.size > 1;
  });
}

test("detector flags names that differ only in case", () => {
  assert.equal(casingCollisions(["a/Milestones.tsx", "a/milestones.ts"]).length, 1);
  assert.equal(casingCollisions(["a/Foo.ts", "a/foo.ts"]).length, 1);
  assert.equal(casingCollisions(["a/milestone-stages.ts", "a/Milestones.tsx"]).length, 0);
  assert.equal(casingCollisions(["a/x.ts", "a/x.test.ts", "b/X.ts"]).length, 0);
});

test("no tracked files in one folder differ only in letter case", () => {
  const out = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 1 << 26 });
  const files = out.split("\0").filter(Boolean);
  assert.deepEqual(casingCollisions(files), []);
});
