import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// NF-S-PRODULJ-WEB: the request form reaches the server only through the shared client.
const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|\baxios\b|["'`]\/?api\/|<form\b[^>]*\baction\s*=/;
const sources = readdirSync(import.meta.dirname).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));

describe("no direct API in the request form", () => {
  it("source files hold no network primitive and no API URL", () => {
    expect(sources).toContain("RequestPanel.tsx");
    for (const f of sources) expect({ f, hit: FORBIDDEN.test(readFileSync(join(import.meta.dirname, f), "utf8")) }).toEqual({ f, hit: false });
  });
  it("the panel's calls are the student client's three, from src/client", () => {
    const panel = readFileSync(join(import.meta.dirname, "RequestPanel.tsx"), "utf8");
    expect(panel).toMatch(/from "[./]+\/src\/client\/student-deadline-requests";/);
    expect(panel).toMatch(/from "[./]+\/src\/client\/api";/);
  });
});
