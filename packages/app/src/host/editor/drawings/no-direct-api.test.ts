import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// WEB-PRILOG-CRTEZ-VERZIJE: the drawings reach the server only through createApi (port.ts); no file holds a network
// primitive, an API URL or a cast around the generated client's types.
const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|\baxios\b|["'`]\/?api\/|<form\b[^>]*\baction\s*=|as unknown as|\/api\/v1/;

describe("no direct API in the drawings", () => {
  it("source files hold no network primitive and no API URL", () => {
    const files = readdirSync(import.meta.dirname).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThan(6);
    for (const f of files) expect({ f, hit: FORBIDDEN.test(readFileSync(join(import.meta.dirname, f), "utf8")) }).toEqual({ f, hit: false });
  });
  it("the editor and the mentor's page mount them", () => {
    const read = (path: string) => readFileSync(join(import.meta.dirname, path), "utf8");
    expect(read("../../student/WorkEditorPage.tsx")).toMatch(/<DrawingsCard assignmentId=\{assignmentId\}/);
    expect(read("../../teacher/n07/ReceiptPage.tsx")).toMatch(/<MentorDrawings assignmentId=\{input\.assignmentId\} studentId=\{input\.studentId\}/);
  });
});
