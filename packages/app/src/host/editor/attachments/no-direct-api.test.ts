import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// WEB-PRILOZI-ISTR: the attachments reach the server only through createApi (port.ts); no file holds a network
// primitive, an API URL or a cast around the generated client's types.
const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|\baxios\b|["'`]\/?api\/|<form\b[^>]*\baction\s*=|as unknown as|\/api\/v1/;

describe("no direct API in the attachments", () => {
  it("source files hold no network primitive and no API URL", () => {
    const files = readdirSync(import.meta.dirname).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThan(6);
    for (const f of files) expect({ f, hit: FORBIDDEN.test(readFileSync(join(import.meta.dirname, f), "utf8")) }).toEqual({ f, hit: false });
  });
  it("the editor, the submitted work and the mentor's page mount them", () => {
    const read = (path: string) => readFileSync(join(import.meta.dirname, path), "utf8");
    expect(read("../../student/WorkEditorPage.tsx")).toMatch(/<AttachmentsCard assignmentId=\{assignmentId\}/);
    expect(read("../../student/WorkEditorPage.tsx")).toMatch(/<SubmittedAttachments assignmentId=\{assignmentId\}/);
    // Under "Predaja rada": the card grows once it is seen, and the block above it must stay where it is.
    const page = read("../../student/WorkEditorPage.tsx");
    expect(page.indexOf("<AttachmentsCard ")).toBeGreaterThan(page.indexOf("<WorkSubmitEntry "));
    expect(read("../../teacher/n07/ReceiptPage.tsx")).toMatch(/<MentorAttachments assignmentId=\{input\.assignmentId\} studentId=\{input\.studentId\}/);
  });
});
