// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { Milestones, MilestonesView } from "./Milestones";
import { readStages, stagesOf, type Stages } from "./milestone-stages";

// Invented stages only. "Today": 10. 12. 2099. at noon, Zagreb.
const NOW = Date.parse("2099-12-10T11:00:00.000Z");
const row = (id: string, title: string, dueAt: string | null) => ({ id, title, dueAt });
const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement | null = null;
afterEach(() => { host?.remove(); host = null; });
async function mount(node: ReturnType<typeof createElement>) {
  host = document.createElement("div");
  document.body.append(host);
  await act(async () => { createRoot(host!).render(node); });
  return host;
}

describe("stagesOf (model)", () => {
  it("sets a future, today's and a past stage against today, in date order, the past one neutral", () => {
    const s = stagesOf([row(ID(1), "Završni nacrt", "2099-12-20T10:00:00Z"), row(ID(2), "Prvi nacrt", "2099-12-01T10:00:00Z"), row(ID(3), "Plan", "2099-12-10T15:00:00Z")], NOW);
    if (s.kind !== "ready") throw new Error("not ready");
    expect(s.stages.map((x) => [x.title, x.when, x.past])).toEqual([["Prvi nacrt", "rok je prošao", true], ["Plan", "danas", false], ["Završni nacrt", "za 10 dana", false]]);
    expect(s.stages[0]?.date).toMatch(/2099/);
  });
  it("uses the singular for one day and keeps an undated stage last, without invented days", () => {
    const s = stagesOf([row(ID(1), "Bez roka", null), row(ID(2), "Sutra", "2099-12-11T10:00:00Z")], NOW);
    if (s.kind !== "ready") throw new Error("not ready");
    expect(s.stages.map((x) => [x.title, x.when])).toEqual([["Sutra", "za 1 dan"], ["Bez roka", null]]);
  });
  it("says empty for no stages", () => { expect(stagesOf([], NOW)).toEqual({ kind: "empty" }); });
});

describe("readStages (reading)", () => {
  const api = (answer: unknown, calls: unknown[] = []) => (() => async (id: string, input: unknown) => { calls.push([id, input]); if (answer instanceof Error) throw answer; return answer; }) as never;
  it("reads work.milestones.get for the document", async () => {
    const calls: unknown[] = [];
    const s = await readStages("dok-1", NOW, api({ ok: true, status: 200, body: { milestones: [{ id: ID(1), title: "Nacrt", description: "", dueAt: "2099-12-12T10:00:00Z", state: "open" }] } }, calls));
    expect(s.kind).toBe("ready");
    expect(calls).toEqual([["work.milestones.get", { params: { documentId: "dok-1" }, query: undefined, body: undefined }]]);
  });
  it("is unavailable (never an empty list) when the read fails or throws, and signedOut on 401", async () => {
    expect(await readStages("d", NOW, api({ ok: false, status: 503, code: "unavailable" }))).toEqual({ kind: "unavailable" });
    expect(await readStages("d", NOW, api(new Error("mreža")))).toEqual({ kind: "unavailable" });
    expect(await readStages("d", NOW, api({ ok: false, status: 401, code: "unauthorized" }))).toEqual({ kind: "signedOut" });
  });
});

describe("Milestones card (DOM)", () => {
  it("lists the stages, marks the past one and separates teacher text from planner text", async () => {
    const stages = stagesOf([row(ID(1), "Prvi nacrt", "2099-12-01T10:00:00Z"), row(ID(2), "Završni nacrt", "2099-12-20T10:00:00Z")], NOW);
    const el = await mount(createElement(Milestones, { documentId: "d", read: async () => stages }));
    const items = [...el.querySelectorAll("[data-stage]")];
    expect(items.map((i) => i.getAttribute("data-stage"))).toEqual(["past", "ahead"]);
    expect(items[0]?.textContent).toContain("rok je prošao");
    expect(items[1]?.textContent).toContain("za 10 dana");
    expect(el.textContent).toContain("Međurokove postavlja nastavnik i on ih vidi.");
    expect(el.textContent).toContain("Brojke planera vidite samo Vi.");
  });
  it("shows 'nije dostupno' for a failed read, not an empty list", async () => {
    const el = await mount(createElement(Milestones, { documentId: "d", read: async () => ({ kind: "unavailable" } as Stages) }));
    expect(el.querySelector("[data-milestones]")?.getAttribute("data-milestones")).toBe("unavailable");
    expect(el.textContent).toContain("Međurokovi nisu dostupni.");
    expect(el.textContent).not.toContain("Nastavnik nije postavio");
  });
  it("shows the empty state only for a real empty answer, and treats a thrown read as unavailable", async () => {
    expect((await mount(createElement(MilestonesView, { stages: { kind: "empty" } }))).textContent).toContain("Nastavnik nije postavio međurokove.");
    host?.remove();
    const el = await mount(createElement(Milestones, { documentId: "d", read: () => Promise.reject(new Error("x")) }));
    expect(el.querySelector("[data-milestones]")?.getAttribute("data-milestones")).toBe("unavailable");
  });
});
