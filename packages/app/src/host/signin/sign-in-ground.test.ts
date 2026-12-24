// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The sign-in stands on the same ground as the signed-in app. The styles live in different
// places, so this fails when the app's ground changes and the sign-in is left behind.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const SIGN_IN = read("./SignIn.module.css");
const SHELL = read("../../../../ui/src/components/side-shell/SideShell.module.css");
const APPEARANCE = read("../settings/display/appearance-settings.css");

describe("the ground of the sign-in", () => {
  it("is the app's plain ground in the dark theme, with no sheet over it", () => {
    expect(APPEARANCE).toMatch(/html:root:not\(\[data-theme="light"\]\) \[data-shell-role\]\[data-ready\]::before \{\n\s+content: none;/);
    expect(SIGN_IN).toMatch(/\.screen \{[^}]*background: var\(--ground\);/);
    expect(SIGN_IN.match(/^\s*(.*)\.backdrop \{[^}]*background:/gm)).toEqual([expect.stringContaining(':root[data-theme="light"] .backdrop')]);
  });

  it("is the app's clear sheet in the light theme", () => {
    const glass = "color-mix(in srgb, var(--glass-panel) 30%, transparent);";
    expect(SHELL).toContain(`background: var(--glass-fill), linear-gradient(var(--sheet-shade), var(--sheet-shade)), ${glass}`);
    expect(SHELL).toMatch(/data-theme="light"\]\) \.shell \{\n\s+--sheet-shade: transparent;/);
    expect(SIGN_IN).toContain(`background: var(--glass-fill), ${glass}`);
  });

  it("carries no light fields of its own", () => {
    expect(SIGN_IN).not.toContain("--ambient");
  });

  // #732: the screen draws with the tokens of the app only.
  it("names no colour of its own", () => {
    expect(SIGN_IN.replace(/\/\*[\s\S]*?\*\//g, "").match(/#[0-9a-fA-F]{3,8}\b/g)).toBeNull();
  });
});
