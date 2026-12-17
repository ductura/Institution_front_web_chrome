import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// NF-N-OBRAZ-WEB: "Objavi pripremljeno" reaches the server only through the transport the page gives.
const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|\baxios\b|["'`]\/?api\/|<form\b/;
const DIR = import.meta.dirname;

describe("no direct API in the publication modules", () => {
  it("source files hold no network primitive and no API URL", () => {
    const files = readdirSync(DIR).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const file of files) expect({ file, hit: FORBIDDEN.test(readFileSync(join(DIR, file), "utf8")) }).toEqual({ file, hit: false });
  });
  it("the work-page publication holds none either and uses @ductura/ui only", () => {
    const dir = join(DIR, "../../work/rubric");
    for (const file of ["AssessmentPublication.tsx", "publication-port.ts", "publication-model.ts"]) {
      const source = readFileSync(join(dir, file), "utf8");
      expect({ file, hit: FORBIDDEN.test(source) }).toEqual({ file, hit: false });
      expect(source).not.toMatch(/style=|#[0-9a-fA-F]{3,6}\b|rgb\(/);
    }
  });
});
