import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// ED-PREDAJA, as WEB-2109 for step 4: the editor's submission dialog reaches the server only through
// step 4's hook and the declaration's ports, and decides on the declaration only from the server.
const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|\baxios\b|["'`]\/?api\/|<form\b[^>]*\baction\s*=/;
const BROWSER_DECLARATION = /sessionStorage|predaja\/Declaration|useSessionTag|confirmationKey|DECLARED_PARAM|isDeclared|[?&]izjava=/;
const sources = readdirSync(import.meta.dirname).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));

describe("no direct API in the editor's submission dialog (ED-PREDAJA)", () => {
  it("holds no network primitive, no API URL and no browser-held declaration", () => {
    expect(sources.length).toBeGreaterThanOrEqual(4);
    for (const f of sources) {
      const text = readFileSync(join(import.meta.dirname, f), "utf8");
      expect({ f, network: FORBIDDEN.test(text), browser: BROWSER_DECLARATION.test(text) }).toEqual({ f, network: false, browser: false });
    }
  });

  it("sends only through step 4's hook and confirms only through the declaration's hook", () => {
    const dialog = readFileSync(join(import.meta.dirname, "SubmitDialog.tsx"), "utf8");
    expect(dialog).toMatch(/from "\.\.\/submit\/use-submit";/);
    expect(dialog).toMatch(/from "\.\.\/declaration\/use-declaration-confirm";/);
    expect(dialog).not.toMatch(/import[^;]*\bsubmitWork\b/);
  });
});
