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
    .flatMap(([, , body]) => [...body!.matchAll(/(?:^|[;\s])(font(?:-family|-size|-weight)?:[^;]+)/g)].map((m) => m[1]!.trim()));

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
    const found = fonts(path, selector).filter((font) => /^font(-family)?:/.test(font));
    expect(found.length).toBeGreaterThan(0);
    for (const font of found) expect(font).toMatch(/var\(--ff-brand\)$/);
  });

  // Outside the app the name is the side rail's own: one size and weight, also in the footers and on a phone.
  it.each([
    ["the side rail", "../components/side-shell/SideShell.module.css", ".brand"],
    ["sign-in and its footer", "../../../app/src/host/signin/SignIn.module.css", ".brand"],
    ["the public header", "../../../app/src/host/public/landing/SiteHeader.module.css", ".home"],
    ["the public footer", "../../../app/src/host/public/landing/Download.module.css", ".home"],
  ])("is written once, in the side rail's size and weight, in %s", (_, path, selector) => {
    expect(fonts(path, selector)).toEqual(["font: 500 var(--fs-display-sm) / 1 var(--ff-brand)"]);
  });
});
