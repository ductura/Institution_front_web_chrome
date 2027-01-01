import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// Check the generated Next app and public assets. Preview files live in a separate Actions job.
const dir = "packages/app";
const markers = ["/web124/", "studio-web-", "ductura:studio:choice68", "window.studioCall", "scripts/design-studio/", "Design Studio 2.0"];
let checked = 0;
for (const subtree of ["public", ".next/static", ".next/server"]) {
  const root = join(dir, subtree);
  for (const relative of readdirSync(root, { recursive: true })) {
    const file = join(root, relative);
    assert.ok(!/(^|\/)(web124|design-studio|pilot124)([./]|$)/i.test(relative), file);
    if (!/\.(?:[cm]?js|css|html|json|rsc)$/i.test(file) || !statSync(file).isFile()) continue;
    const body = readFileSync(file, "utf8");
    for (const marker of markers) assert.ok(!body.includes(marker), "Studio marker " + marker + " in " + file);
    checked++;
  }
}
assert.ok(checked > 0);
console.log("Studio isolation verified in", checked, "files");
