import { describe, expect, it, vi } from "vitest";
import type { Door } from "../../lekta/izvjestaj/model";
import type { RulesRead } from "../format-check/format-rules-port";
import { checkWork, profileFor, type Steps } from "./run";

const ready = (profileId: string | null): RulesRead => ({
  kind: "ready",
  rules: {} as never,
  faculty: profileId === null ? null : { profileId, packageVersion: "1", citationStyle: null, rules: [] },
});
const report = { profile: "Ogledni profil", issues: [], checks: [], details: {}, preview: { paragraphs: [{ index: 1, text: "Uvod" }] } };

function steps(over: Partial<Steps> = {}, analyze = vi.fn(async () => report)) {
  const door = { profiles: () => [{ id: "p1" }], analyze, cancel: vi.fn(), cancelled: () => false } as unknown as Door;
  const all: Steps = {
    latest: async () => ({ versionId: "4", savedAt: "2026-12-19T10:00:00Z" }),
    docx: async () => ({ ok: true, blob: new Blob(["x"]), snapshotSha256: "s", fileName: "rad.docx" }),
    rules: async () => ready("p1"),
    lekta: async () => door,
    ...over,
  };
  return { all, analyze };
}
const work = { documentId: "d1", assignmentId: "a1" };
const run = (s: Steps, w: { documentId: string; assignmentId?: string } = work) => checkWork(w, s, new AbortController().signal);

describe("profileFor", () => {
  it("takes the assignment's profile only when Lekta has it", () => {
    expect(profileFor(ready("p1"), [{ id: "p1" }])).toBe("p1");
    expect(profileFor(ready("p2"), [{ id: "p1" }])).toBeNull();
    expect(profileFor(ready(null), [{ id: "p1" }])).toBeNull();
    expect(profileFor({ kind: "unavailable" }, [{ id: "p1" }])).toBeNull();
  });
});

describe("checkWork", () => {
  it("analyzes the saved version's .docx with the assignment's profile", async () => {
    const docx = vi.fn(async () => ({ ok: true as const, blob: new Blob(["x"]), snapshotSha256: "s", fileName: "rad.docx" }));
    const { all, analyze } = steps({ docx });
    const out = await run(all);
    expect(docx).toHaveBeenCalledWith("d1", "4", expect.any(AbortSignal));
    expect(analyze).toHaveBeenCalledWith(expect.any(File), "p1", expect.any(Function), expect.any(Function));
    expect(out).toMatchObject({ kind: "done", savedAt: "2026-12-19T10:00:00Z", profile: "Ogledni profil", findings: [], paragraphs: [{ index: 1, text: "Uvod" }] });
  });

  it("asks for a save first when the work has no saved version", async () => {
    const { all, analyze } = steps({ latest: async () => null });
    expect(await run(all)).toEqual({ kind: "notSaved" });
    expect(analyze).not.toHaveBeenCalled();
  });

  it("never checks with another profile", async () => {
    const { all, analyze } = steps({ rules: async () => ready("nepoznat") });
    expect(await run(all)).toEqual({ kind: "noProfile" });
    expect(await run(steps().all, { documentId: "d1" })).toEqual({ kind: "noProfile" });
    expect(analyze).not.toHaveBeenCalled();
  });

  it("names a sign-in or an unavailable file", async () => {
    expect(await run(steps({ rules: async () => ({ kind: "signIn" }) }).all)).toEqual({ kind: "signedOut" });
    expect(await run(steps({ docx: async () => ({ ok: false, reason: "signedOut" }) }).all)).toEqual({ kind: "signedOut" });
    expect(await run(steps({ docx: async () => ({ ok: false, reason: "notFound" }) }).all)).toEqual({ kind: "unavailable" });
    expect(await run(steps({ latest: async () => "unavailable" }).all)).toEqual({ kind: "unavailable" });
  });

  it("says the file could not be read when Lekta fails", async () => {
    const { all } = steps({}, vi.fn(async () => { throw new Error("neispravan zip"); }));
    expect(await run(all)).toEqual({ kind: "failed" });
  });

  it("gives nothing once stopped", async () => {
    const controller = new AbortController();
    const { all, analyze } = steps({ latest: async () => { controller.abort(); return { versionId: "4", savedAt: "" }; } });
    expect(await checkWork(work, all, controller.signal)).toBeNull();
    expect(analyze).not.toHaveBeenCalled();
  });
});
