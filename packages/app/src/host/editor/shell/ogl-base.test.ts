// ED-OGL-OSNOVA: the chrome base is the sample's (public/ogledni-rad), in one file; the old serif no longer reaches the chrome.
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const BASE = readFileSync(new URL("./ogl-base.css", import.meta.url), "utf8");
const LOOK = readFileSync(new URL("./prototype-look.css", import.meta.url), "utf8");
const SAMPLE = readFileSync(new URL("../../../../public/ogledni-rad/theme.css", import.meta.url), "utf8");

describe("editor chrome base", () => {
  it("uses the sample's UI face and body", () => {
    expect(SAMPLE).toContain("--ui:Instrument,'Segoe UI',sans-serif");
    expect(BASE).toContain('--ff-ui: Instrument, "Segoe UI", sans-serif;');
    expect(BASE).toContain("--ff-display: var(--ff-ui);");
    expect(BASE).toContain("body { font: 400 var(--fs-ui)/1.48 var(--ff-ui); }");
  });
  it("keeps the serif for the paper only", () => {
    expect(LOOK).toContain("--ff-manuscript:");
    expect(LOOK).not.toMatch(/--ff-display\s*:/);
  });
});
