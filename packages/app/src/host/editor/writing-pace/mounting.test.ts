import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// WEB-TEMPO-PISANJA: the card is used by the student's work page once (the sample has no pace line in the panel foot), and the module reaches
// the server only through src/client.
describe("the pace is mounted", () => {
  it("WorkEditorPage.tsx mounts the card in the instructions and no pace line in the footer", () => {
    const source = readFileSync(join(import.meta.dirname, "../../student/WorkEditorPage.tsx"), "utf8");
    expect(source.match(/<WritingPaceCard assignmentId=\{assignmentId\}/g)).toHaveLength(1);
    expect(source).not.toMatch(/WritingPaceLine/);
  });
  it("no network primitive, no API URL and no cast past the contract types", () => {
    const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|\baxios\b|["'`]\/?api\/|as unknown as/;
    const files = readdirSync(import.meta.dirname).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(4);
    for (const f of files) expect({ f, hit: FORBIDDEN.test(readFileSync(join(import.meta.dirname, f), "utf8")) }).toEqual({ f, hit: false });
  });
});
