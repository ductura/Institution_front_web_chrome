import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// WEB-2161: N-12 reaches the server only through src/client, never through a network primitive of its own.
const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|\baxios\b|["'`]\/?api\//;

describe("no direct API in N-12 module", () => {
  it("source files hold no network primitive and no API URL", () => {
    const files = readdirSync(import.meta.dirname).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(3);
    for (const file of files) {
      const source = readFileSync(join(import.meta.dirname, file), "utf8");
      expect({ file, hit: FORBIDDEN.test(source) }).toEqual({ file, hit: false });
    }
  });

  it("the records are the calm rows of @ductura/ui, not a list or table of its own (DIZ-MIRNO-KONZULTACIJE)", () => {
    const source = readFileSync(join(import.meta.dirname, "N12Consultations.tsx"), "utf8");
    expect(source).toMatch(/import \{[^}]*\bCalmRows\b[^}]*\bCalmRow\b[^}]*\} from "@ductura\/ui"|import \{[^}]*\bCalmRow\b[^}]*\bCalmRows\b[^}]*\} from "@ductura\/ui"/);
    expect(source).toContain("<CalmRows");
    expect(source).toContain("<CalmRow ");
    expect(source).not.toMatch(/<(?:table|ul|ol)\b|\bDataTable\b/);
  });
});
