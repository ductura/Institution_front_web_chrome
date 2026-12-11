import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// NF-N-SKUPNO-WEB: the bulk actions reach the server only through the transport the page gives; no module here
// holds a network primitive or an API URL, and the bar's actions are the shared components of @ductura/ui.
const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|\baxios\b|["'`]\/?api\/|<form\b/;
const DIR = import.meta.dirname;

describe("no direct API in the bulk actions", () => {
  it("source files hold no network primitive and no API URL", () => {
    const files = readdirSync(DIR).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(6);
    for (const file of files) expect({ file, hit: FORBIDDEN.test(readFileSync(join(DIR, file), "utf8")) }).toEqual({ file, hit: false });
  });

  it("the bar is built of @ductura/ui, with no colour of its own", () => {
    const source = readFileSync(join(DIR, "SkupnoBar.tsx"), "utf8");
    expect(source).toMatch(/import \{[^}]*\bDialog\b[^}]*\bCheckbox\b|import \{[^}]*\bCheckbox\b[^}]*\bDialog\b/);
    expect(source).not.toMatch(/style=|#[0-9a-fA-F]{3,6}\b|rgb\(|color:/);
  });
});
