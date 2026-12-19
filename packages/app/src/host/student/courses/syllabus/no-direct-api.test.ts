import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// NF-KOL-SILABUS-WEB: the syllabus reaches the server only through the shared client (src/client).
const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|\baxios\b|["'`]\/?api\/|<form\b[^>]*\baction\s*=/;
const sources = readdirSync(import.meta.dirname).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));

describe("no direct API in the syllabus", () => {
  it("source files hold no network primitive and no API URL", () => {
    expect(sources).toEqual(expect.arrayContaining(["Syllabus.tsx", "port.ts", "model.ts"]));
    for (const f of sources) expect({ f, hit: FORBIDDEN.test(readFileSync(join(import.meta.dirname, f), "utf8")) }).toEqual({ f, hit: false });
  });
  it("the port calls the contract's operation by its name, and no write", () => {
    const port = readFileSync(join(import.meta.dirname, "port.ts"), "utf8");
    expect(port).toContain("student.course-syllabus.get");
    expect(port).not.toContain("teacher.course-syllabus");
  });
});
