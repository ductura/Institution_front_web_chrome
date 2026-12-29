import { afterEach, expect, it, vi } from "vitest";
import vectors from "@/client/migration-contract-vectors.generated.json" with { type: "json" };
import { readCurrentDeclaration, type DeclarationTarget } from "./current-declaration";

const documentId = "izmisljeni-dokument-1";
const assignmentId = "3a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c01";
const studentId = "5e4d3c2b-1a09-4f8e-8d7c-6b5a4f3e2d01";
const teacher = { role: "teacher", documentId } as const;
const student = { role: "student", documentId, assignmentId } as const;
const work = { documentId, assignmentId, studentId, studentName: null, state: "predano", prevDocumentId: null, nextDocumentId: null };
const vector = (route: string, name: string) =>
  vectors.find(v => v.route === route && v.name === name)!.response.body as Record<string, unknown>;
const used = vector("teacher.declaration-third.get", "bound-with-conversation");
const unused = vector("teacher.declaration-third.get", "bound-declaration");
const withheld = vector("teacher.declaration-fourth.get", "withheld");
const empty = vector("student.declaration-third.get", "success");
const bound = { ...empty, state: "bound", version: 1, submitted: true, currentRevision: 3,
  payload: used.payload, declarationSha256: used.declarationSha256 };
const base = "/api/v1/teacher/assignments/" + assignmentId + "/students/" + studentId;
const workPath = "/api/v1/teacher/works/" + documentId;

afterEach(() => vi.unstubAllGlobals());

async function read(target: DeclarationTarget, replies: unknown[], expireAt = Infinity) {
  const paths: string[] = [];
  vi.stubGlobal("location", { origin: "https://primjer.invalid" });
  vi.stubGlobal("fetch", async (input: URL | string) => {
    paths.push(new URL(String(input)).pathname);
    const reply = replies.shift();
    if (reply === undefined) throw new Error("offline");
    const status = typeof reply === "number" ? reply : 200;
    return new Response(JSON.stringify(reply), { status, headers: { "content-type": "application/json" } });
  });
  const result = await readCurrentDeclaration(target, () => paths.length < expireAt);
  return { paths, result };
}

it("reads the student's bound statement only, never the attached conversation", async () => {
  expect(await read(student, [bound])).toEqual({
    result: { use: "used", recorded: 1 }, paths: ["/api/v1/student/assignments/" + assignmentId + "/declaration-v3"],
  });
  expect((await read(student, [{ ...bound, payload: unused.payload }])).result).toEqual({ use: "unused", recorded: 0 });
  expect((await read(student, [empty])).result).toBe("pending");
});

it("never substitutes a draft, an outdated declaration or a different work", async () => {
  for (const patch of [
    { submitted: false }, { state: "draft" }, { state: "stale" }, { state: "confirmed" }, { declarationSha256: null },
    { currentRevision: 4 }, { payload: null },
  ]) expect((await read(student, [{ ...bound, ...patch }])).result).toBe("unavailable");
  expect((await read({ ...student, documentId: "other" }, [bound])).result).toBe("unavailable");
  expect((await read({ ...student, assignmentId: studentId }, [bound])).result).toBe("unavailable");
});

it("reads the teacher's current work and only the declaration, including a late submission", async () => {
  expect(await read(teacher, [work, used])).toEqual({ result: { use: "used", recorded: 1 }, paths: [workPath, base + "/declaration-v3"] });
  expect((await read(teacher, [{ ...work, state: "nakon_roka" }, unused])).result).toEqual({ use: "unused", recorded: 0 });
  expect((await read(teacher, [work, vector("teacher.declaration-third.get", "no-live-submission")])).result).toBe("pending");
});

it("refuses a mismatch and never opens declarations for an unsubmitted work", async () => {
  for (const patch of [{ documentId: "other" }, { state: "ceka" }, { state: "nije_predano" }]) {
    expect(await read(teacher, [{ ...work, ...patch }, used])).toEqual({ result: "unavailable", paths: [workPath] });
  }
  for (const patch of [{ assignmentId: studentId }, { studentId: assignmentId }]) {
    expect((await read(teacher, [{ ...work, ...patch }, used])).result).toBe("unavailable");
  }
  expect((await read({ ...teacher, documentId: "other" }, [{ ...work, documentId: "other" }, used])).result).toBe("unavailable");
});

it("treats a withheld declaration as withheld irrespective of its AI fields", async () => {
  expect(await read(teacher, [work, 503, withheld])).toEqual({
    result: "withheld", paths: [workPath, base + "/declaration-v3", base + "/declaration-v4"],
  });
  expect(await read(teacher, [work, 404, used])).toEqual({ result: "unavailable", paths: [workPath, base + "/declaration-v3"] });
});

it("discards stale responses and sends no further request once the session changes", async () => {
  for (const n of [0, 1, 2, 3]) {
    const { result, paths } = await read(teacher, [work, 503, withheld], n);
    expect(result).toBe("signedOut");
    expect(paths).toHaveLength(n);
  }
  expect((await read(student, [bound], 1)).result).toBe("signedOut");
  expect((await read(teacher, [work, used], 2)).result).toBe("signedOut");
  expect((await read(teacher, [work, 401])).result).toBe("signedOut");
  expect((await read(student, [401])).result).toBe("signedOut");
  expect((await read(student, [])).result).toBe("unavailable");
});

it("keeps a negative declaration separate from recorded transfers and never counts unbound ones", async () => {
  const transfers = (used.payload as { ai: { recorded: unknown[] } }).ai.recorded;
  const payload = (unused.payload as { ai: object });
  const ai = { ...payload.ai, recorded: transfers };
  const attached = { ...payload, ai };
  expect((await read(student, [{ ...bound, payload: attached }])).result).toEqual({ use: "unused", recorded: 1 });
  expect((await read(teacher, [work, { ...unused, payload: attached }])).result).toEqual({ use: "unused", recorded: 1 });
  const unbound = vector("teacher.declaration-third.get", "bound-with-unbound-transfers");
  expect((await read(teacher, [work, unbound])).result).toEqual({ use: "unused", recorded: 0 });
  for (const extra of [{ ai: { unbound: transfers } }, {
    payload: { ...attached, ai: { ...ai, recorded: [...transfers, ...transfers] } },
  }]) {
    expect((await read(teacher, [work, { ...unused, payload: attached, ...extra }])).result)
      .toEqual({ use: "unused", recorded: null });
  }
});
