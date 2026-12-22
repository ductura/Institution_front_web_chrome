import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// NF-N-PRIGOVOR-WEB: the teacher's answer to an objection reaches the server only through src/client.
const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|\baxios\b|["'`]\/?api\/|as unknown as/;

describe("no direct API in the teacher's answer to an objection", () => {
  it("its source files hold no network primitive, no API URL and no cast past the contract types", () => {
    const files = ["ObjectionAnswers.tsx", "objection-port.ts"].map((f) => join(import.meta.dirname, f));
    for (const file of files) expect({ file, hit: FORBIDDEN.test(readFileSync(file, "utf8")) }).toEqual({ file, hit: false });
  });
});
