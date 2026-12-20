import { describe, expect, it } from "vitest";

import { readRubricHistory, type Call } from "./port";

type Answer = { ok: true; status: 200; body: unknown } | { ok: false; status: number; code: string };
const ok = (body: unknown): Answer => ({ ok: true, status: 200, body });
const bad = (status: number): Answer => ({ ok: false, status, code: "x" });
const LV = [{ label: "Slabo", descriptor: "" }, { label: "Dobro", descriptor: "" }, { label: "Odlično", descriptor: "" }];
const fake = (routes: Record<string, () => Answer>, seen: string[] = []): Call =>
  (async (id: string) => { seen.push(id); return routes[id]!(); }) as unknown as Call;
const base = {
  "teacher.assignment-rubric.get": () => ok({ version: 2, criteria: [{ id: "teza", title: "Teza", levels: LV }] }),
  "teacher.assignment-rubric-stats.get": () => ok({ version: 2, criteria: [{ criterionId: "teza", levelLow: 1, levelMiddle: 0, levelHigh: 0, works: 1 }] }),
  "teacher.assignment-rubric-changes.get": () => ok({ changes: [] }),
};

describe("rubric history port", () => {
  it("reads the rubric, counts and change record through the three routes", async () => {
    const seen: string[] = [];
    const r = await readRubricHistory(fake(base, seen), "z1");
    expect(r.kind).toBe("ready");
    if (r.kind === "ready") { expect(r.stats?.criteria).toHaveLength(1); expect(r.changes).toEqual([]); }
    expect(seen.sort()).toEqual(Object.keys(base).sort());
  });
  it("keeps a failed counts or change read apart from the rubric", async () => {
    const r = await readRubricHistory(fake({ ...base, "teacher.assignment-rubric-stats.get": () => bad(503), "teacher.assignment-rubric-changes.get": () => { throw new Error("net"); } }), "z1");
    expect(r).toMatchObject({ kind: "ready", stats: null, changes: null });
  });
  it("answers no rubric, foreign, signed out, not a teacher and a malformed rubric as such", async () => {
    const none = () => ok({ version: 0, criteria: [] });
    expect((await readRubricHistory(fake({ ...base, "teacher.assignment-rubric.get": none }), "z1")).kind).toBe("noRubric");
    expect((await readRubricHistory(fake({ ...base, "teacher.assignment-rubric.get": () => bad(404) }), "tuđi")).kind).toBe("notFound");
    expect((await readRubricHistory(fake({ ...base, "teacher.assignment-rubric.get": () => bad(401) }), "z1")).kind).toBe("signedOut");
    expect((await readRubricHistory(fake({ ...base, "teacher.assignment-rubric.get": () => bad(403) }), "z1")).kind).toBe("notTeacher");
    expect((await readRubricHistory(fake({ ...base, "teacher.assignment-rubric.get": () => ok({ version: 1, criteria: [{ id: "x", title: "X", levels: LV.slice(0, 2) }] }) }), "z1")).kind).toBe("unavailable");
  });
});
