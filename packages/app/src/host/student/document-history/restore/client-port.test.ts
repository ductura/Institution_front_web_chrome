import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createApi } from "../../../../../../../src/client/api.ts";
import type { SheetDocument } from "@/components/editor/evidence-session";
import type { EditBoundary, IsolatedEditResult } from "@/components/editor/isolated-edit";
import { clientRestorePort, restorableDocument, type RestoreApplication, type RestoreEditor } from "./client-port";

// PIL-D7-OBNOVA. Invented text only.
const baseUrl = "https://ductura.example.invalid";
const VERSION_1 = JSON.stringify({ schemaVersion: 1, nodes: [
  { type: "heading", id: "11111111-1111-4111-8111-111111111111", level: 2, children: [{ type: "text", text: "Uvod", marks: [] }] },
  { type: "paragraph", id: "22222222-2222-4222-8222-222222222222", children: [{ type: "text", text: "Ogledni odlomak prve verzije.", marks: [] }] },
] });
const listed = (...revisions: number[]) => ({
  versions: revisions.map((revision) => ({ kind: "checkpoint", revision, savedMinute: "2026-11-20T09:15:00.000Z" })),
  nextBeforeRevision: null,
});

/** Serves the two version reads; `heads` is the head the list reports on each read, in order. */
function serving(heads: number[], { status = 200, record, origins }: {
  status?: number; record?: (body: { fromRevision: number; revision: number }) => Response;
  /** The answer to the ranges of origin of version 1; by default none are stored for it. */
  origins?: () => Response;
} = {}) {
  let read = 0;
  return vi.fn<typeof fetch>(async (url, init) => {
    const path = new URL(String(url)).pathname;
    if (status !== 200) return Response.json({ code: "unauthorized" }, { status });
    if (path === "/api/v1/works/rad-1/versions") {
      const head = heads[Math.min(read++, heads.length - 1)]!;
      return Response.json(listed(...Array.from({ length: head }, (_, i) => i + 1)));
    }
    if (path === "/api/v1/works/rad-1/versions/1") return Response.json({ revision: 1, document: VERSION_1 });
    // ORIG-VRACANJE-WEB: the ranges of origin of the restored revision (none stored for version 1 here).
    if (path === "/api/v1/works/rad-1/origin-segments" && new URL(String(url)).searchParams.get("revision") === "1") {
      return origins ? origins() : Response.json({ revision: 1, segments: [] });
    }
    if (path === "/api/v1/works/rad-1/restores" && init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as { fromRevision: number; revision: number };
      return record ? record(body) : Response.json({ outcome: "recorded", revision: body.revision });
    }
    return Response.json({ code: "not_found" }, { status: 404 });
  });
}

const boundary = (document: SheetDocument, revision: number): EditBoundary => ({ document, revision, segmentHash: String(revision).repeat(64), localSeq: revision });
function confirmed(document: SheetDocument, base = 3): Extract<IsolatedEditResult<RestoreApplication>, { kind: "confirmed" }> {
  return { kind: "confirmed", value: { kind: "applied", current: () => true }, before: boundary(document, base), after: boundary(document, base + 1) };
}
function pending(document: SheetDocument, base = 3, receipt = async (): Promise<"confirmed" | "waiting" | "signedOut"> => "waiting"):
Extract<IsolatedEditResult<RestoreApplication>, { kind: "pending" }> {
  const saved = confirmed(document, base);
  return { kind: "pending", value: saved.value, before: saved.before, target: saved.after, receipt };
}

function fakeEditor(over: Partial<RestoreEditor> = {}): RestoreEditor & { applied: SheetDocument[] } {
  const applied: SheetDocument[] = [];
  return {
    applied,
    documentId: () => "rad-1",
    signedOut: () => false,
    writable: () => true,
    unconfirmed: () => false,
    edits: () => 0,
    isolate: async (document, base) => { applied.push(document); return confirmed(document, base); },
    ...over,
  };
}

const paths = (fetchImpl: ReturnType<typeof serving>) =>
  fetchImpl.mock.calls.map(([url, init]) => `${init?.method ?? "GET"} ${new URL(String(url)).pathname}`);
const records = (fetchImpl: ReturnType<typeof serving>) => fetchImpl.mock.calls
  .filter(([url]) => String(url).endsWith("/restores")).map(([, init]) => JSON.parse(String(init?.body)));
afterEach(() => { vi.useRealTimers(); });

describe("restore real port (PIL-D7-OBNOVA)", () => {
  it("(1) puts version 1 into the editor once and is saved only on the server's verified receipt; nothing is deleted", async () => {
    const fetchImpl = serving([3]);
    const editor = fakeEditor();
    const outcome = await clientRestorePort(editor, createApi({ baseUrl, fetchImpl })).restore("rad-1", 1, 3);
    expect(outcome).toEqual({ kind: "saved" });
    expect(editor.applied).toEqual([restorableDocument(VERSION_1)]);
    expect(records(fetchImpl)).toEqual([{ fromRevision: 1, revision: 4 }]);
  });

  it("passes the source revision to the isolated journal operation and uses its durable annotation", async () => {
    const fetchImpl = serving([3]);
    const recordRestore = vi.fn(async () => "confirmed" as const);
    const isolate = vi.fn<RestoreEditor["isolate"]>(async (document, base) => ({
      ...confirmed(document, base), recordRestore,
    }));
    const outcome = await clientRestorePort(fakeEditor({ isolate }), createApi({ baseUrl, fetchImpl })).restore("rad-1", 1, 3);
    expect(outcome).toEqual({ kind: "saved" });
    expect(isolate).toHaveBeenCalledWith(restorableDocument(VERSION_1), 3, 0, 1, []);
    expect(recordRestore).toHaveBeenCalledOnce();
    expect(records(fetchImpl)).toEqual([]);
  });

  describe("ORIG-VRACANJE-WEB: the ranges of origin of the restored version", () => {
    const restoreWith = async (origins: () => Response) => {
      const fetchImpl = serving([3], { origins });
      const isolate = vi.fn<RestoreEditor["isolate"]>(async (document, base) => confirmed(document, base));
      const outcome = await clientRestorePort(fakeEditor({ isolate }), createApi({ baseUrl, fetchImpl })).restore("rad-1", 1, 3);
      return { outcome, isolate, fetchImpl };
    };
    const A = "22222222-2222-4222-8222-222222222222";

    it("asks for the ranges of exactly the restored revision", async () => {
      const { fetchImpl } = await restoreWith(() => Response.json({ revision: 1, segments: [] }));
      const asked = fetchImpl.mock.calls.map(([url]) => new URL(String(url))).filter((url) => url.pathname.endsWith("/origin-segments"));
      expect(asked.map((url) => url.searchParams.get("revision"))).toEqual(["1"]);
    });

    it.each([
      ["the server cannot say", () => Response.json({ code: "unavailable" }, { status: 503 })],
      ["the ranges are not found", () => Response.json({ code: "not_found" }, { status: 404 })],
      ["the answer names another revision", () => Response.json({ revision: 2, segments: [] })],
    ])("restores nothing when %s", async (_name, origins) => {
      const { outcome, isolate, fetchImpl } = await restoreWith(origins);
      expect(outcome).toEqual({ kind: "unavailable" });
      expect(isolate).not.toHaveBeenCalled();
      expect(records(fetchImpl)).toEqual([]);
    });

    it("a revision with no stored ranges (null) gives the editor no ranges, whatever the list holds", async () => {
      const { outcome, isolate } = await restoreWith(() => Response.json({
        revision: null, segments: [{ blockId: A, start: 0, end: 4, kind: "typed", segmentRef: null }],
      }));
      expect(outcome).toEqual(expect.objectContaining({ kind: "saved" }));
      expect(isolate).toHaveBeenCalledWith(restorableDocument(VERSION_1), 3, 0, 1, []);
    });

    it("passes the version's ranges to the editor as the server kept them", async () => {
      const { outcome, isolate } = await restoreWith(() => Response.json({ revision: 1, segments: [
        { blockId: A, start: 0, end: 8, kind: "typed", segmentRef: null },
        { blockId: A, start: 8, end: 16, kind: "pasted_unknown", segmentRef: null, unknownInput: true },
        { blockId: A, start: 16, end: 29, kind: "assistant_inserted", segmentRef: null },
      ] }));
      expect(outcome).toEqual(expect.objectContaining({ kind: "saved" }));
      expect(isolate).toHaveBeenCalledWith(restorableDocument(VERSION_1), 3, 0, 1, [
        { blockId: A, start: 0, end: 8, kind: "typed" },
        { blockId: A, start: 8, end: 16, kind: "unknown_input" },
        { blockId: A, start: 16, end: 29, kind: "assistant_inserted" },
      ]);
    });
  });

  it("keeps a durable annotation pending without posting a second independent request", async () => {
    vi.useFakeTimers();
    const fetchImpl = serving([3]);
    const recordRestore = vi.fn(async (): Promise<"confirmed" | "waiting"> => "waiting");
    const editor = fakeEditor({ isolate: async (document, base) => ({ ...confirmed(document, base), recordRestore }) });
    const outcome = await clientRestorePort(editor, createApi({ baseUrl, fetchImpl })).restore("rad-1", 1, 3);
    expect(outcome.kind).toBe("pending");
    expect(recordRestore).toHaveBeenCalledOnce();
    if (outcome.kind !== "pending" || !outcome.receipt) throw new Error("no pending annotation");
    recordRestore.mockResolvedValueOnce("confirmed");
    const waited = outcome.receipt();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await waited).toBe("confirmed");
    expect(records(fetchImpl)).toEqual([]);
    expect(recordRestore).toHaveBeenCalledTimes(2);
  });

  it("(2) a stale base gives stale and never touches the newer text", async () => {
    const newer = fakeEditor();
    expect(await clientRestorePort(newer, createApi({ baseUrl, fetchImpl: serving([5]) })).restore("rad-1", 1, 3))
      .toEqual({ kind: "stale", currentRevision: 5 });
    expect(newer.applied).toEqual([]);
    // Text typed in this tab and not yet confirmed is newer than any listed version.
    const typing = fakeEditor({ unconfirmed: () => true });
    const fetchImpl = serving([3]);
    expect(await clientRestorePort(typing, createApi({ baseUrl, fetchImpl })).restore("rad-1", 1, 3))
      .toEqual({ kind: "stale", currentRevision: 3 });
    expect(typing.applied).toEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
    // Typing that starts during the reads is caught before anything is applied.
    let calls = 0;
    const late = fakeEditor({ unconfirmed: () => calls++ > 0 });
    expect(await clientRestorePort(late, createApi({ baseUrl, fetchImpl: serving([3]) })).restore("rad-1", 1, 3))
      .toEqual({ kind: "stale", currentRevision: 3 });
    expect(late.applied).toEqual([]);
    // A change typed AND confirmed during the reads leaves nothing unconfirmed, but the count moved.
    let count = 0;
    const confirmedMeanwhile = fakeEditor({ edits: () => count++ });
    expect(await clientRestorePort(confirmedMeanwhile, createApi({ baseUrl, fetchImpl: serving([3]) })).restore("rad-1", 1, 3))
      .toEqual({ kind: "stale", currentRevision: 3 });
    expect(confirmedMeanwhile.applied).toEqual([]);
  });

  it("a second restore while the first runs is refused and applies nothing", async () => {
    let release: (value: IsolatedEditResult<RestoreApplication>) => void = () => {};
    const editor = fakeEditor();
    editor.isolate = (document) => { editor.applied.push(document); return new Promise((resolve) => { release = resolve; }); };
    const port = clientRestorePort(editor, createApi({ baseUrl, fetchImpl: serving([3]) }));
    const first = port.restore("rad-1", 1, 3);
    expect(await port.restore("rad-1", 1, 3)).toEqual({ kind: "unavailable" });
    await vi.waitFor(() => expect(editor.applied).toHaveLength(1));
    release(confirmed(restorableDocument(VERSION_1)!));
    expect(await first).toEqual({ kind: "saved" });
    expect(editor.applied).toHaveLength(1);
  });

  it("(3) a sign-out gives signedOut and loses nothing", async () => {
    const before = fakeEditor({ signedOut: () => true });
    const none = serving([3]);
    expect(await clientRestorePort(before, createApi({ baseUrl, fetchImpl: none })).restore("rad-1", 1, 3)).toEqual({ kind: "signedOut" });
    expect(none).not.toHaveBeenCalled();
    expect(before.applied).toEqual([]);
    expect(await clientRestorePort(fakeEditor(), createApi({ baseUrl, fetchImpl: serving([3], { status: 401 }) })).restore("rad-1", 1, 3))
      .toEqual({ kind: "signedOut" });
    // Signed out while the receipt was awaited: the text is already in the sheet and the journal.
    const during = fakeEditor();
    during.isolate = async (document) => { during.applied.push(document); return { kind: "signedOut", applied: true }; };
    expect(await clientRestorePort(during, createApi({ baseUrl, fetchImpl: serving([3]) })).restore("rad-1", 1, 3)).toEqual({ kind: "signedOut" });
    expect(during.applied).toHaveLength(1);
  });

  it("waits for the operation's own receipt before posting the label, and retries the same target only", async () => {
    vi.useFakeTimers();
    const said: ("confirmed" | "waiting")[] = ["waiting", "confirmed"];
    const fetchImpl = serving([3]);
    const editor = fakeEditor({ isolate: async (doc, base) => pending(doc, base, async () => said.shift() ?? "waiting") });
    const port = clientRestorePort(editor, createApi({ baseUrl, fetchImpl }));
    const outcome = await port.restore("rad-1", 1, 3);
    expect(outcome).toMatchObject({ kind: "pending" });
    expect(records(fetchImpl)).toEqual([]);
    if (outcome.kind !== "pending" || !outcome.receipt) throw new Error("no pending receipt");
    const waiting = outcome.receipt();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await waiting).toBe("waiting");
    expect(records(fetchImpl)).toEqual([]);
    const received = outcome.receipt();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await received).toBe("confirmed");
    expect(records(fetchImpl)).toEqual([{ fromRevision: 1, revision: 4 }]);
    expect(await outcome.receipt()).toBe("confirmed");
    expect(records(fetchImpl)).toHaveLength(1);
  });

  it("no receipt in time is pending, never saved", async () => {
    const fetchImpl = serving([3]);
    expect(await clientRestorePort(fakeEditor({ isolate: async (doc, base) => pending(doc, base) }), createApi({ baseUrl, fetchImpl })).restore("rad-1", 1, 3))
      .toMatchObject({ kind: "pending" });
    expect(records(fetchImpl)).toEqual([]);
  });

  it("a closed sheet, a refused change or a text the editor cannot take is unavailable", async () => {
    const api = () => createApi({ baseUrl, fetchImpl: serving([3]) });
    expect(await clientRestorePort(fakeEditor({ writable: () => false }), api()).restore("rad-1", 1, 3)).toEqual({ kind: "unavailable" });
    expect(await clientRestorePort(fakeEditor({ isolate: async () => ({ kind: "unavailable", applied: false }) }), api()).restore("rad-1", 1, 3)).toEqual({ kind: "unavailable" });
    expect(await clientRestorePort(fakeEditor(), api()).restore("rad-1", 2, 3)).toEqual({ kind: "unavailable" });
    expect(restorableDocument("{")).toBeNull();
    expect(restorableDocument(JSON.stringify({ schemaVersion: 2, nodes: [] }))).toBeNull();
  });

  it.each([
    null, [], "text", {},
    { ...JSON.parse(VERSION_1), extra: true },
    { ...JSON.parse(VERSION_1), schemaVersion: 0 },
    { ...JSON.parse(VERSION_1), schemaVersion: 5 },
    { ...JSON.parse(VERSION_1), nodes: [JSON.parse(VERSION_1).nodes[0], JSON.parse(VERSION_1).nodes[0]] },
    { ...JSON.parse(VERSION_1), nodes: [{ ...JSON.parse(VERSION_1).nodes[1], children: [{ type: "text", text: "a\u0000b", marks: [] }] }] },
    { ...JSON.parse(VERSION_1), nodes: [{ ...JSON.parse(VERSION_1).nodes[1], children: [{ type: "text", text: "a\ud800b", marks: [] }] }] },
    { schemaVersion: 3, nodes: JSON.parse(VERSION_1).nodes, sources: [{ id: "source" }] },
    { schemaVersion: 4, nodes: JSON.parse(VERSION_1).nodes, sources: [], cover: { extra: true } },
  ])("rejects malformed, unsupported or unstorable versions without repairing them: %j", (document) => {
    expect(restorableDocument(JSON.stringify(document))).toBeNull();
  });

  it("refuses another work before reading or changing the open editor", async () => {
    const fetchImpl = serving([3]);
    const editor = fakeEditor({ documentId: () => "drugi-rad" });
    expect(await clientRestorePort(editor, createApi({ baseUrl, fetchImpl })).restore("rad-1", 1, 3)).toEqual({ kind: "unavailable" });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(editor.applied).toEqual([]);
  });

  it("a byte-identical version is unchanged and creates neither a new revision nor a restore label", async () => {
    const fetchImpl = serving([3]);
    const editor = fakeEditor({ isolate: async (document, base) => ({
      kind: "unchanged", value: { kind: "unchanged" }, before: boundary(document, base),
    }) });
    expect(await clientRestorePort(editor, createApi({ baseUrl, fetchImpl })).restore("rad-1", 1, 3)).toEqual({ kind: "unchanged" });
    expect(editor.applied).toEqual([]);
    expect(records(fetchImpl)).toEqual([]);
  });

  it("never claims nothing changed when saving failed after the command already applied", async () => {
    const fetchImpl = serving([3]);
    expect(await clientRestorePort(fakeEditor({ isolate: async () => ({ kind: "unavailable", applied: true }) }), createApi({ baseUrl, fetchImpl })).restore("rad-1", 1, 3))
      .toEqual({ kind: "pending" });
    expect(records(fetchImpl)).toEqual([]);
  });

  it.each(["revision", "document"] as const)("refuses an isolated result with a different %s", async (field) => {
    const fetchImpl = serving([3]);
    const editor = fakeEditor({ isolate: async (doc, base) => {
      const saved = confirmed(doc, base);
      if (field === "revision") saved.after.revision += 1;
      else saved.after.document = { ...doc, nodes: [] };
      return saved;
    } });
    expect(await clientRestorePort(editor, createApi({ baseUrl, fetchImpl })).restore("rad-1", 1, 3)).toEqual({ kind: "pending" });
    expect(records(fetchImpl)).toEqual([]);
  });

  it("a label failure retries the same revision without applying the document again", async () => {
    vi.useFakeTimers();
    let attempts = 0;
    const fetchImpl = serving([3], { record: ({ revision }) => ++attempts === 1
      ? Response.json({ code: "unavailable" }, { status: 503 }) : Response.json({ outcome: "already_recorded", revision }) });
    const editor = fakeEditor();
    const result = await clientRestorePort(editor, createApi({ baseUrl, fetchImpl })).restore("rad-1", 1, 3);
    expect(result.kind).toBe("pending");
    if (result.kind !== "pending" || !result.receipt) throw new Error("no pending label");
    const retry = result.receipt();
    expect(result.receipt()).toBe(retry);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await retry).toBe("confirmed");
    expect(editor.applied).toHaveLength(1);
    expect(records(fetchImpl)).toEqual([{ fromRevision: 1, revision: 4 }, { fromRevision: 1, revision: 4 }]);
  });

  it.each([
    ["no matching revision", () => Response.json({ outcome: "no_matching_revision" })],
    ["404", () => Response.json({ code: "not_found" }, { status: 404 })],
    ["422", () => Response.json({ code: "invalid_input" }, { status: 422 })],
  ] as const)("a label the server will never take (%s) is refused once and never asked again", async (_name, answer) => {
    vi.useFakeTimers();
    const fetchImpl = serving([3], { record: () => answer() });
    const editor = fakeEditor();
    const result = await clientRestorePort(editor, createApi({ baseUrl, fetchImpl })).restore("rad-1", 1, 3);
    expect(result.kind).toBe("pending");
    if (result.kind !== "pending" || !result.receipt) throw new Error("no pending label");
    expect(await result.receipt()).toBe("refused");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await result.receipt()).toBe("refused");
    expect(records(fetchImpl)).toEqual([{ fromRevision: 1, revision: 4 }]);
    expect(editor.applied).toHaveLength(1);
  });

  it.each(["recorded", "already_recorded", "no_matching_revision"])("does not confirm an unrelated %s response", async (outcome) => {
    const fetchImpl = serving([3], { record: () => Response.json(outcome === "no_matching_revision" ? { outcome } : { outcome, revision: 2 }) });
    expect(await clientRestorePort(fakeEditor(), createApi({ baseUrl, fetchImpl })).restore("rad-1", 1, 3)).toMatchObject({ kind: "pending" });
    expect(records(fetchImpl)).toHaveLength(1);
  });

  it.each(["temporary preview", "sign-out"] as const)("does not post after a pending receipt during %s", async (interruption) => {
    vi.useFakeTimers();
    let current = true;
    let signedOut = false;
    const receipt = vi.fn(async () => {
      current = false;
      signedOut = interruption === "sign-out";
      return "confirmed" as const;
    });
    const fetchImpl = serving([3]);
    const editor = fakeEditor({ signedOut: () => signedOut, isolate: async (doc, base) => ({
      ...pending(doc, base, receipt), value: { kind: "applied", current: () => current },
    }) });
    const result = await clientRestorePort(editor, createApi({ baseUrl, fetchImpl })).restore("rad-1", 1, 3);
    if (result.kind !== "pending" || !result.receipt) throw new Error("no pending receipt");
    const check = result.receipt();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await check).toBe(interruption === "sign-out" ? "signedOut" : "waiting");
    expect(records(fetchImpl)).toEqual([]);
    if (interruption === "temporary preview") {
      current = true;
      const resumed = result.receipt();
      await vi.advanceTimersByTimeAsync(2_000);
      expect(await resumed).toBe("confirmed");
      expect(receipt).toHaveBeenCalledOnce();
      expect(records(fetchImpl)).toEqual([{ fromRevision: 1, revision: 4 }]);
    }
  });

  it.each([
    ["durable", "temporary preview"], ["durable", "sign-out"],
    ["direct", "temporary preview"], ["direct", "sign-out"],
  ] as const)("checks the session again after a %s annotation response during %s", async (backend, interruption) => {
    vi.useFakeTimers();
    let current = true;
    let signedOut = false;
    let attempts = 0;
    let applications = 0;
    const afterResponse = () => {
      if (++attempts === 1) {
        current = false;
        signedOut = interruption === "sign-out";
      }
    };
    const recordRestore = vi.fn(async () => { afterResponse(); return "confirmed" as const; });
    const fetchImpl = serving([3], { record: ({ revision }) => {
      afterResponse();
      return Response.json({ outcome: "already_recorded", revision });
    } });
    const editor = fakeEditor({ signedOut: () => signedOut, isolate: async (doc, base) => {
      applications++;
      return {
        ...confirmed(doc, base), value: { kind: "applied", current: () => current },
        ...(backend === "durable" ? { recordRestore } : {}),
      };
    } });
    const result = await clientRestorePort(editor, createApi({ baseUrl, fetchImpl })).restore("rad-1", 1, 3);
    expect(attempts).toBe(1);
    expect(result.kind).toBe(interruption === "sign-out" ? "signedOut" : "pending");
    if (interruption === "temporary preview") {
      if (result.kind !== "pending" || !result.receipt) throw new Error("no pending annotation");
      current = true;
      const resumed = result.receipt();
      await vi.advanceTimersByTimeAsync(1_000);
      expect(await resumed).toBe("confirmed");
      expect(attempts).toBe(2);
    }
    expect(applications).toBe(1);
    expect(records(fetchImpl)).toEqual(backend === "durable" ? [] :
      Array.from({ length: attempts }, () => ({ fromRevision: 1, revision: 4 })));
    expect(recordRestore).toHaveBeenCalledTimes(backend === "durable" ? attempts : 0);
  });

  it("keeps two pending restore targets separate when later typing or restoring has happened", async () => {
    vi.useFakeTimers();
    const fetchImpl = serving([3, 4]);
    const editor = fakeEditor({ isolate: async (doc, base) => pending(doc, base, async () => "confirmed") });
    const port = clientRestorePort(editor, createApi({ baseUrl, fetchImpl }));
    const first = await port.restore("rad-1", 1, 3);
    const second = await port.restore("rad-1", 1, 4);
    if (first.kind !== "pending" || !first.receipt || second.kind !== "pending" || !second.receipt) throw new Error("no pending receipts");
    const one = first.receipt();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await one).toBe("confirmed");
    expect(records(fetchImpl)).toEqual([{ fromRevision: 1, revision: 4 }]);
    const two = second.receipt();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await two).toBe("confirmed");
    expect(records(fetchImpl)).toEqual([{ fromRevision: 1, revision: 4 }, { fromRevision: 1, revision: 5 }]);
  });

  it("the port reaches only the version reads and the exact restore label route; document writing stays in the saver", async () => {
    const fetchImpl = serving([3]);
    await clientRestorePort(fakeEditor(), createApi({ baseUrl, fetchImpl })).restore("rad-1", 1, 3);
    expect(paths(fetchImpl)).toEqual(["GET /api/v1/works/rad-1/versions", "GET /api/v1/works/rad-1/versions/1", "GET /api/v1/works/rad-1/origin-segments", "POST /api/v1/works/rad-1/restores"]);
    const imports = (file: string) => [...readFileSync(join(import.meta.dirname, file), "utf8").matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]).sort();
    expect(imports("client-port.ts")).toEqual([
      "../../../../../../../src/client/api.ts", "../../../../../../../src/client/origin-segments.ts", "../../../../../../../src/client/time-machine.ts", "../../../../../../../src/client/revision-restore.ts",
      "./model", "@/domain/document", "@/components/editor/evidence-session", "@/components/editor/isolated-edit", "@/domain/forensics/jcs", "@/editor",
    ].sort());
    // The editor bridge sends nothing itself: no src/client call, only the editor's own provider, and the origin
    // registry that marks a restored version as no one's typing (ORIG-VRSTA-WEB). It calls no route itself.
    // Its one src/client import is a type (the shape of a stored range), never a call.
    expect(readFileSync(join(import.meta.dirname, "restore-editor.ts"), "utf8")).toContain('import type { OriginSegment } from "@/client/origin-segments";');
    expect(imports("restore-editor.ts")).toEqual([
      "./client-port", "@/client/origin-segments", "@/components/editor/LocalDocument", "@/components/editor/origin/origin-tracker", "@/components/editor/evidence-session",
      "@/components/editor/isolated-edit", "@/domain/forensics/jcs", "@/editor", "@tiptap/core", "@tiptap/pm/state", "react",
    ].sort());
  });
});
