import { describe, expect, it } from "vitest";

import { drawing, version } from "./fixtures";
import { describe as form, fileProblem, latest, needsPreview, parseDrawing, parseDrawings, previewProblem } from "./model";

describe("drawings model", () => {
  it("reads a drawing with its versions and picks the newest by number", () => {
    const d = drawing({ versions: [version(2), version(1)] });
    expect(parseDrawing(d)).toEqual(d);
    expect(latest(d).version).toBe(2);
  });
  it("reads nothing off the contract: bad id, media type, digest, empty versions, extra shape", () => {
    expect(parseDrawing({ ...drawing(), drawingId: "x" })).toBeNull();
    expect(parseDrawing({ ...drawing(), versions: [] })).toBeNull();
    expect(parseDrawing({ ...drawing(), versions: [version(1, { file: { ...version(1).file, mediaType: "image/gif" as never } })] })).toBeNull();
    expect(parseDrawing({ ...drawing(), versions: [version(1, { file: { ...version(1).file, sha256: "abc" } })] })).toBeNull();
    expect(parseDrawing({ ...drawing(), versions: [version(1, { version: 0 })] })).toBeNull();
    expect(parseDrawings({ drawings: [drawing(), { nope: 1 }] })).toBeNull();
    expect(parseDrawings({ drawings: "x" })).toBeNull();
    expect(parseDrawings({ drawings: [] })).toEqual([]);
  });
  it("checks the file before sending: type, size, name", () => {
    expect(fileProblem(null)).toBe("noFile");
    expect(fileProblem({ name: "a.dwg", size: 10 })).toBeNull();
    expect(fileProblem({ name: "A.DXF", size: 10 })).toBeNull();
    expect(fileProblem({ name: "a.exe", size: 10 })).toBe("type");
    expect(fileProblem({ name: "a.dwg", size: 0 })).toBe("emptyFile");
    expect(fileProblem({ name: "a.dwg", size: 16 * 1024 * 1024 + 1 })).toBe("tooLarge");
    expect(fileProblem({ name: "../a.dwg", size: 1 })).toBe("fileName");
    expect(previewProblem({ name: "a.dwg", size: 1 })).toBe("type");
    expect(previewProblem({ name: "a.png", size: 1 })).toBeNull();
  });
  it("holds the contract's bounds: 16 MiB a file, 8 MiB a separate picture, 512 KiB an SVG", () => {
    const MIB = 1024 * 1024;
    expect(fileProblem({ name: "a.pdf", size: 16 * MIB })).toBeNull();
    expect(fileProblem({ name: "a.svg", size: MIB / 2 })).toBeNull();
    expect(fileProblem({ name: "A.SVG", size: MIB / 2 + 1 })).toBe("svgTooLarge");
    expect(previewProblem({ name: "a.pdf", size: 8 * MIB })).toBeNull();
    expect(previewProblem({ name: "a.pdf", size: 8 * MIB + 1 })).toBe("tooLarge");
    expect(previewProblem({ name: "a.svg", size: MIB / 2 + 1 })).toBe("svgTooLarge");
    expect(previewProblem(null)).toBe("noFile");
    expect(["a.dwg", "A.DXF ", "a.pdf", "a.png", "a.svg", "dwg"].map(needsPreview)).toEqual([true, true, false, false, false, false]);
  });
  it("requires a title for a new drawing and a note for a version, and never cuts a long one", () => {
    expect(form({ title: " ", summary: "", summaryRequired: false })).toEqual({ ok: false, problem: "title" });
    expect(form({ title: "T", summary: "", summaryRequired: false })).toEqual({ ok: true, title: "T", summary: null });
    expect(form({ title: null, summary: "  ", summaryRequired: true })).toEqual({ ok: false, problem: "summary" });
    expect(form({ title: null, summary: "x".repeat(501), summaryRequired: true })).toEqual({ ok: false, problem: "summaryLong" });
    expect(form({ title: "t".repeat(201), summary: "", summaryRequired: false })).toEqual({ ok: false, problem: "titleLong" });
  });
});
