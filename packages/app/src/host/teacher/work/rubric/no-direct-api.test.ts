import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// NF-N-OCJENA-WEB: the working grade reaches the server only through src/client, never past the generated types.
const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|\baxios\b|["'`]\/?api\/|as unknown as/;

describe("no direct API in the working grade", () => {
  it("its source files hold no network primitive, no API URL and no cast past the contract types", () => {
    // The model and the port both roles use live in shared/; they are held to the same rule.
    const files = [import.meta.dirname, join(import.meta.dirname, "../../../shared/work-grade")].flatMap((dir) =>
      readdirSync(dir).filter((f) => /^(WorkGrade|work-grade).*\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)).map((f) => join(dir, f)));
    expect(files.length).toBe(3);
    for (const file of files) expect({ file, hit: FORBIDDEN.test(readFileSync(file, "utf8")) }).toEqual({ file, hit: false });
  });
});
