import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// Daniel 24 Dec 2026: the name beside the mark looks the same in the light theme as in the dark one. One token carries
// its face, and no theme names it again.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const TOKENS = read("./tokens.css");

/** The font declarations of every rule whose last selector is `selector`. */
const fonts = (path: string, selector: string) =>
  [...read(path).replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, name]) => name!.trim().endsWith(selector))
    .flatMap(([, , body]) => [...body!.matchAll(/(?:^|[;\s])(font(?:-family)?:[^;]+)/g)].map((m) => m[1]!.trim()));

describe("the name beside the mark", () => {
  it("has one face, set once and outside every theme", () => {
    expect(TOKENS.match(/--ff-brand:/g)).toHaveLength(1);
    expect(TOKENS).toMatch(/\n:root \{\n  --ff-brand: var\(--font-display-plain\), Georgia, serif;\n\}/);
  });

  it.each([
    ["the side rail", "../components/side-shell/SideShell.module.css", ".brand"],
    ["the editor", "../../../../src/components/editor/WorkspaceTopBar.module.css", ".brand"],
    ["the catalogue shell", "../../../../src/components/shell/AppShell.module.css", ".brand"],
    ["the teacher's Studio", "../../../app/src/host/teacher/n06/studio.module.css", ".brand"],
    ["the Studio dialog", "../../../app/src/host/teacher/n06/studio-dialog.module.css", ".logo"],
  ])("takes that face in %s and in no other way", (_, path, selector) => {
    const found = fonts(path, selector);
    expect(found.length).toBeGreaterThan(0);
    for (const font of found) expect(font).toMatch(/var\(--ff-brand\)$/);
  });
});
