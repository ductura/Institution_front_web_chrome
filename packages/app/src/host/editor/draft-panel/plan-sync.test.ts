import { describe, expect, it, vi } from "vitest";

import { EMPTY_PLAN, type DraftPlan } from "./draft-model";
import type { PlanApi, PlanRead, PlanWrite } from "./plan-api";
import { mergeVersionedPlan, savePlan, type PlanIntent } from "./plan-sync";

const id = "00000000-0000-4000-8000-000000000001";
const initial: DraftPlan = { question: "Pitanje", purposes: { [id]: "Polazište" }, terms: [] };
const term = { term: "Izraz", definition: "Kako se pojam shvaća u ovom radu", kind: "term" as const };
const withQuestion = (question: string): DraftPlan => ({ ...initial, question });
const versions = { stateVersion: "9007199254740993", lastClearedVersion: "1" };
const intent: PlanIntent = { base: initial, plan: withQuestion("Moje pitanje"), versions };
const snapshot = (plan: DraftPlan, stateVersion = versions.stateVersion, lastClearedVersion = versions.lastClearedVersion) =>
  ({ plan, stateVersion, lastClearedVersion });

function save(reads: PlanRead[], writes: PlanWrite[], draft = intent) {
  const api: PlanApi = {
    read: vi.fn(async (): Promise<PlanRead> => reads.shift() ?? { kind: "unavailable" }),
    write: vi.fn(async (): Promise<PlanWrite> => writes.shift() ?? { kind: "unavailable" }),
  };
  const result = savePlan(api, "work", draft, [], new AbortController().signal, () => true);
  return { api, result };
}
const ready = (...args: Parameters<typeof snapshot>): PlanRead => ({ kind: "ready", ...snapshot(...args) });
const saved = (...args: Parameters<typeof snapshot>): PlanWrite => ({ kind: "saved", ...snapshot(...args) });

describe("versioned plan merge", () => {
  it("joins changes to different fields and normalizes equivalent accents", () => {
    const mine = { ...withQuestion("Čitanje"), purposes: {} };
    const other = { ...withQuestion("Čitanje"), terms: [term] };
    expect(mergeVersionedPlan(initial, mine, other)).toEqual({ plan: { question: "Čitanje", purposes: {}, terms: [term] }, conflicts: [] });
  });

  it("requires a choice for edit versus remove and for competing definitions of the same glossary term", () => {
    const before = { ...initial, terms: [term] };
    const mine = { ...before, purposes: {}, terms: [{ ...term, definition: "Moje" }] };
    const other = { ...before, purposes: { [id]: "Druga svrha" }, terms: [{ ...term, term: "IZRAZ", definition: "Spremljeno", kind: "abbreviation" as const }] };
    const { conflicts } = mergeVersionedPlan(before, mine, other);
    expect(conflicts).toMatchObject([{ field: "purpose", mine: null, saved: "Druga svrha" }, { field: "term" }]);
    const choices = new Map([[conflicts[0]!.id, "saved"], [conflicts[1]!.id, "mine"]] as const);
    expect(mergeVersionedPlan(before, mine, other, choices)).toEqual({ plan: { ...mine, purposes: other.purposes }, conflicts: [] });
  });
});

describe("conditional plan writes", () => {
  it("retries a disjoint 409 once against the read version and keeps the response as base", async () => {
    const other = { ...initial, terms: [term] };
    const confirmed = { ...other, question: "Moje pitanje" };
    const { api, result } = save([ready(initial), ready(other, "9007199254740994")], [
      { kind: "conflict" }, saved(confirmed, "9007199254740995"),
    ]);
    expect(await result).toMatchObject({ kind: "saved", current: snapshot(confirmed, "9007199254740995") });
    expect(vi.mocked(api.write).mock.calls.map((call) => call.slice(1, 3))).toEqual([
      [intent.plan, "9007199254740993"], [confirmed, "9007199254740994"],
    ]);
  });

  it("recognizes the saved intent after an uncertain result without a second write", async () => {
    const { api, result } = save([ready(initial), ready(intent.plan, "9007199254740994")], [{ kind: "uncertain" }]);
    expect(await result).toMatchObject({ kind: "saved", current: snapshot(intent.plan, "9007199254740994") });
    expect(api.write).toHaveBeenCalledOnce();
  });

  it("requires review when another device recreated identical content after a clear", async () => {
    const recreated = snapshot(intent.plan, "9007199254740995", "9007199254740994");
    const { api, result } = save([ready(initial), { kind: "ready", ...recreated }], [{ kind: "conflict" }]);
    expect(await result).toEqual({ kind: "review", reason: "cleared", current: { kind: "ready", ...recreated }, conflicts: [] });
    expect(api.write).toHaveBeenCalledOnce();
  });

  it("reports a simultaneous change of the question without retrying it", async () => {
    const { api, result } = save([ready(initial), ready(withQuestion("Drugo pitanje"), "9007199254740994")], [{ kind: "conflict" }]);
    expect(await result).toMatchObject({ kind: "review", reason: "fields", conflicts: [{ field: "question", mine: "Moje pitanje", saved: "Drugo pitanje" }] });
    expect(api.write).toHaveBeenCalledOnce();
  });

  it("halts automatic writes after a clear and recreation, or when a local copy has no version", async () => {
    const clear = save([ready(withQuestion("Nakon brisanja"), "9007199254740995", "9007199254740994")], []);
    expect(await clear.result).toMatchObject({ kind: "review", reason: "cleared" });
    expect(clear.api.write).not.toHaveBeenCalled();
    const old = save([ready(initial)], [], { ...intent, versions: undefined });
    expect(await old.result).toMatchObject({ kind: "review", reason: "unversioned" });
    expect(old.api.write).not.toHaveBeenCalled();
  });

  it("never performs a third write after two uncertain attempts", async () => {
    const { api, result } = save([ready(initial), ready(initial), ready(initial)], [{ kind: "uncertain" }, { kind: "uncertain" }]);
    expect(await result).toEqual({ kind: "unavailable" });
    expect(api.write).toHaveBeenCalledTimes(2);
  });
});
