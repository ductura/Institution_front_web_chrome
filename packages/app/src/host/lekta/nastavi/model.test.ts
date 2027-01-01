import { describe, expect, it, vi } from "vitest";

import { SHOWN_ASSIGNMENTS, continueInDuctura, editorRoute, readTargets } from "./model";

// LM-P1-WEB: invented ids and files only.
const A1 = "20000000-0000-4000-8000-000000000001";
const A2 = "20000000-0000-4000-8000-000000000002";
const WORK = "30000000-0000-4000-8000-000000000001";
const file = (name = "rad.docx") => new File([new Uint8Array([80, 75, 3, 4])], name);

type Call = (op: string, args: { params?: unknown; body?: unknown }) => Promise<unknown>;
const api = (handler: Call) => handler as never;

const assignments = (rows: { id: string; state: string; due?: string; title?: string }[]) => ({
  ok: true, status: 200, body: { assignments: rows.map((r) => ({ assignmentId: r.id, title: r.title ?? "Zadatak", courseId: A2, courseName: "Kolegij", opensAt: "2026-01-01T00:00:00.000Z", dueAt: r.due ?? "2027-01-01T00:00:00.000Z", workState: r.state })) },
});

describe("readTargets", () => {
  it("offers only assignments with no work yet, soonest due first", async () => {
    const call = api(async () => assignments([
      { id: A1, state: "in_progress" }, { id: A2, state: "not_started", due: "2027-03-01T00:00:00.000Z", title: "B" },
      { id: "20000000-0000-4000-8000-000000000003", state: "not_started", due: "2027-02-01T00:00:00.000Z", title: "A" },
      { id: "20000000-0000-4000-8000-000000000004", state: "submitted" }, { id: "20000000-0000-4000-8000-000000000005", state: "returned" },
    ]));
    const result = await readTargets(call);
    expect(result.kind).toBe("ok");
    if (result.kind === "ok") expect(result.targets.map((t) => t.title)).toEqual(["A", "B"]);
  });

  it("counts what it does not show", async () => {
    const rows = Array.from({ length: SHOWN_ASSIGNMENTS + 5 }, (_, i) => ({ id: `20000000-0000-4000-8000-${String(i).padStart(12, "0")}`, state: "not_started" }));
    const result = await readTargets(api(async () => assignments(rows)));
    expect(result.kind === "ok" && [result.targets.length, result.total]).toEqual([SHOWN_ASSIGNMENTS, SHOWN_ASSIGNMENTS + 5]);
  });

  it("says empty, signed out and unavailable apart (an empty list is not a failure)", async () => {
    expect(await readTargets(api(async () => assignments([{ id: A1, state: "submitted" }])))).toEqual({ kind: "empty" });
    expect(await readTargets(api(async () => ({ ok: false, status: 401, code: "unauthorized" })))).toEqual({ kind: "signedOut" });
    expect(await readTargets(api(async () => ({ ok: false, status: 500, code: "x" })))).toEqual({ kind: "unavailable" });
    expect(await readTargets(api(async () => { throw new Error("net"); }))).toEqual({ kind: "unavailable" });
  });
});

const started = { kind: "zapocet" as const, work: { assignmentId: A1, workId: WORK, language: "hr" as const, rulesVersion: 1 } };
const previewBody = { importId: "imp-1", manifestSha256: "a".repeat(64), source: "docx", evidenceKind: "x", fileFormat: "docx", fileName: "rad.docx", expiresAt: "2027-01-01T00:00:00.000Z", content: { nodes: [{ type: "paragraph", children: [{ text: "Jedna dva tri", marks: [] }] }] } };

describe("continueInDuctura", () => {
  const ops: string[] = [];
  const good: Call = async (op) => {
    ops.push(op);
    return op === "work.imports.post" ? { ok: true, status: 201, body: previewBody } : { ok: true, status: 200, body: { importId: "imp-1", eventId: "ev-1" } };
  };

  it("starts the work, previews and confirms the same file, in that order", async () => {
    ops.length = 0;
    const result = await continueInDuctura(file(), A1, api(good), { start: async () => started });
    expect(result).toEqual({ kind: "continued", workId: WORK, assignmentId: A1, words: 3 });
    expect(ops).toEqual(["work.imports.post", "work.imports.confirm.post"]);
    expect(editorRoute(A1)).toBe(`/student/radni-prostor/${A1}`);
  });

  it("never reaches the import when the work was not started (foreign or unknown reads as denied, no hint)", async () => {
    ops.length = 0;
    for (const [answer, expected] of [
      [{ kind: "nije-pronaden" }, "denied"], [{ kind: "bez-pristupa", access: "denied" }, "denied"],
      [{ kind: "bez-pristupa", access: "expired" }, "signedOut"], [{ kind: "bez-pristupa", access: "signedOut" }, "signedOut"],
      [{ kind: "prvo-obavijest" }, "noticeFirst"], [{ kind: "nepoznato" }, "unavailable"],
    ] as const) {
      expect(await continueInDuctura(file(), A1, api(good), { start: async () => answer })).toEqual({ kind: expected });
    }
    expect(ops).toEqual([]);
  });

  it("does not confirm a refused file, and says why", async () => {
    ops.length = 0;
    const refused: Call = async (op) => { ops.push(op); return { ok: false, status: 400, code: "invalid_document" }; };
    expect(await continueInDuctura(file(), A1, api(refused), { start: async () => started })).toEqual({ kind: "refused", reason: "unreadable" });
    expect(await continueInDuctura(file("rad.txt"), A1, api(refused), { start: async () => started })).toEqual({ kind: "refused", reason: "type" });
    expect(ops).toEqual(["work.imports.post"]);
  });

  it("an expired or changed preview is not a continued work", async () => {
    const call: Call = async (op) => op === "work.imports.post" ? { ok: true, status: 201, body: previewBody } : { ok: false, status: 409, code: "import_expired" };
    expect(await continueInDuctura(file(), A1, api(call), { start: async () => started })).toEqual({ kind: "expired" });
  });
});

describe("continueInDuctura and Word comments", () => {
  const comments = [{ nodeId: "x", quote: "Jedna", text: "Dodaj izvor.", shortened: false }];
  const call: Call = async (op) => op === "work.imports.post"
    ? { ok: true, status: 201, body: { ...previewBody, comments } }
    : { ok: true, status: 200, body: { importId: "imp-1", eventId: "ev-1" } };
  const continued = () => continueInDuctura(file(), A1, api(call), { start: async () => started });

  it("keeps them, or says that this browser could not", async () => {
    const held = new Map<string, string>();
    let full = false;
    vi.stubGlobal("window", { dispatchEvent: () => true, localStorage: {
      getItem: (key: string) => held.get(key) ?? null,
      setItem: (key: string, value: string) => { if (full) throw new Error("full"); held.set(key, value); },
      removeItem: (key: string) => { held.delete(key); },
    } });
    expect(await continued()).toMatchObject({ kind: "continued", comments: "saved" });
    expect([...held.values()].join()).toContain("Dodaj izvor.");
    full = true;
    held.clear();
    expect(await continued()).toMatchObject({ kind: "continued", comments: "notSaved" });
    vi.unstubAllGlobals();
  });
});
