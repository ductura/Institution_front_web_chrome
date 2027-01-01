// @vitest-environment jsdom
// FAK-3 (attack plan Ductus#2098, D-349): the student sees which rules the work follows, why, and what is offered; the
// choice is the student's. The profile ids are real ones of Lekta's registry; no person or work appears here.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { requestDialog } from "../../../../../../../src/components/editor/commands/dialog-request.ts";
import { RulesHost } from "../RulesHost";
import { preloadLazyParts } from "../../../lazy-part";
import { workRulesHr as t } from "./messages.hr";
import { PROFILE_NAMES, searchFaculties } from "./names";
import type { RulesRead } from "../../format-check/format-rules-port";
import { rulesHr } from "../messages.hr";
import { REASONS, workRulesOf, type SaveOutcome, type WorkRulesRead } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeAll(preloadLazyParts);

const BASE = { wordMin: null, wordMax: 3000, minSources: 0, requiredSections: [], citationStyle: "apa" as const, font: "Arial", size: 12, spacing: 1.5 };
const FACULTY = { profileId: "fsb-diplomski", source: "faculty", reason: null, confirmed: true, offered: ["fsb-diplomski"] };
const none = (reason: string, offered: string[] = []) => ({ profileId: null, source: "none", reason, confirmed: null, offered });
const answer = (inForce: unknown, more: object = {}) => ({ mode: "unit", profileId: null, inForce, mayChoose: true, submitted: null, ...more });

describe("workRulesOf", () => {
  it("reads the rules of the faculty and every reason why there are none", () => {
    expect(workRulesOf(answer(FACULTY))).toEqual({ mode: "unit", inForce: FACULTY, mayChoose: true, submitted: null });
    for (const reason of REASONS) expect(workRulesOf(answer(none(reason)))?.inForce?.reason).toBe(reason);
  });
  it("takes a server without the new part as one that does not say", () => {
    expect(workRulesOf({ mode: "free", profileId: null })).toMatchObject({ mode: "free", inForce: null, mayChoose: true });
  });
  it("tells a submission whose rules could not be determined from one that was not recorded", () => {
    expect(workRulesOf(answer(FACULTY, { submitted: { source: null, reason: "not_computed" } }))?.submitted).toEqual({ source: null, reason: "not_computed" });
    expect(workRulesOf(answer(FACULTY, { submitted: { source: null, reason: null } }))?.submitted).toEqual({ source: null, reason: null });
  });
  it.each([
    ["no object", null], ["an unknown mode", { ...answer(FACULTY), mode: "locked" }],
    ["a profile without a source", answer({ ...FACULTY, source: "none" })], ["an unknown reason", answer(none("because"))],
    ["no word on confirmation", answer({ ...FACULTY, confirmed: null })], ["no offers", answer({ ...FACULTY, offered: null })],
    ["an unknown origin of a submission", answer(FACULTY, { submitted: { source: "teacher", reason: null } })],
  ])("refuses %s, so it never looks like a work without rules", (_name, body) => {
    expect(workRulesOf(body)).toBeNull();
  });
});

describe("the names of the profiles", () => {
  it("names the faculty and the kind of every profile", () => {
    expect(PROFILE_NAMES.size).toBeGreaterThan(400);
    expect(PROFILE_NAMES.get("fsb-diplomski")).toMatchObject({ faculty: "Fakultet strojarstva i brodogradnje", kind: "Diplomski rad", study: null });
  });
  it("adds the study only where the faculty has more profiles of the kind", () => {
    expect(PROFILE_NAMES.get("fpzg-politologija-zavrsni")?.study).toContain("Politologija");
  });
  it("finds a faculty by a part of its name, without diacritics, and by its short name", () => {
    expect(searchFaculties("STROJARSTVA zagreb")).toEqual([]);
    expect(searchFaculties("politickih").map((f) => f.unitId)).toContain("fpzg");
    expect(searchFaculties("fsb").map((f) => f.unitId)).toContain("fsb");
    expect(searchFaculties("  ")).toEqual([]);
  });

  it("never names two rules of a faculty alike", () => {
    const seen = [...PROFILE_NAMES.values()].map((n) => `${n.unitId} ${n.kind} ${n.study ?? ""}`);
    expect(seen.filter((name, i) => seen.indexOf(name) !== i)).toEqual([]);
    expect(PROFILE_NAMES.get("fpzg-novinarstvo-zavrsni-av")?.kind).toBe("Audiovizualni završni rad");
  });
});

describe("Zahtjevi rada of a real work", () => {
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
  let root: Root | undefined;
// IDE-B6: the window's parts load when it opens; here they are loaded first, so that they render at once.
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  const open = async (first: object, then: object = first, outcome: SaveOutcome = "saved", { waits = false, ...props }: { waits?: boolean; [prop: string]: unknown } = {}) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    let body = first;
    const readWork = vi.fn(async (): Promise<WorkRulesRead> => {
      const rules = workRulesOf(body);
      return rules ? { kind: "ready", rules } : { kind: "unavailable" };
    });
    // The server sends the values of the rules that hold, and none for general rules.
    const holds = () => {
      const id = workRulesOf(body)?.inForce?.profileId;
      return id ? { profileId: id, packageVersion: "1.2.0", citationStyle: "apa" as const, rules: [] } : null;
    };
    const saveWork = vi.fn(async () => { if (outcome === "saved") body = then; return outcome; });
    const readFormat = vi.fn(async (): Promise<RulesRead> => ({ kind: "ready", rules: BASE, faculty: holds() }));
    await act(async () => {
      root?.render(h(RulesHost, { assignmentId: "a-1", readFormat, readReal: async () => null, readTools: async () => ({ ok: false, reason: "unavailable" }) as const, readWork, saveWork, ...props }));
    });
    await act(async () => { requestDialog("rules"); });
    await vi.waitFor(async () => { await act(async () => undefined); if (!waits && body.hasOwnProperty("inForce")) expect(section()).not.toBeNull(); });
    return { readWork, saveWork, readFormat };
  };
  const section = () => document.querySelector("[data-work-rules]");
  const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith(label));
  const click = (label: string) => act(async () => { button(label)!.click(); });

  it("names the student's faculty and says why its rules hold, with nothing invented beside it", async () => {
    await open(answer(FACULTY));
    const text = document.body.textContent!;
    expect(text).toContain("Fakultet strojarstva i brodogradnje");
    expect(text).toContain(t.source.faculty);
    expect(text).toContain(t.confirmed);
    expect(text).not.toContain("Primjer");
    expect(text).not.toContain("ogledn");
    expect(section()!.querySelector("[aria-pressed]")).toBeNull();
  });
  it("offers an essay the rules for a seminar paper, which hold once the student takes them (9.20)", async () => {
    const taken = { profileId: "effectus-seminarski", source: "student", reason: null, confirmed: false, offered: ["effectus-seminarski"] };
    const { saveWork, readWork } = await open(answer(none("offered", ["effectus-seminarski"])), answer(taken, { mode: "other", profileId: "effectus-seminarski" }));
    expect(section()!.textContent).toContain(t.general);
    expect(section()!.textContent).toContain(t.reason.offered);
    expect(button(t.back)).toBeUndefined();
    await click("Seminarski rad");
    expect(saveWork).toHaveBeenCalledWith("a-1", "other", "effectus-seminarski");
    expect(readWork).toHaveBeenCalledTimes(2);
    expect(section()!.textContent).toContain(t.source.student);
    expect(section()!.textContent).toContain(t.partly);
    expect(document.querySelector("[role=status]")!.textContent).toBe(t.saved);
    await click(t.back);
    expect(saveWork).toHaveBeenLastCalledWith("a-1", "unit", null);
  });
  it("keeps the rules and says so when the choice was refused", async () => {
    const { readWork } = await open(answer(FACULTY), answer(FACULTY), "notServed");
    await click(t.free);
    expect(document.body.textContent).toContain(t.failed.notServed);
    expect(section()!.textContent).toContain(t.source.faculty);
    expect(readWork).toHaveBeenCalledTimes(1);
  });
  it("takes the rules of another faculty found by its name", async () => {
    const { saveWork } = await open(answer(none("no_unit")));
    await click(t.other);
    const search = document.querySelector<HTMLInputElement>("input[type=search]")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, "fsb");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click("Diplomski rad");
    expect(saveWork).toHaveBeenCalledWith("a-1", "other", "fsb-diplomski");
  });
  it("only shows the rules to a member whose team's document another member holds, and in a read-only work", async () => {
    await open(answer(none("study", ["beta", "gama"]), { mayChoose: false }));
    expect(section()!.textContent).toContain(t.team);
    expect(section()!.querySelector("button")).toBeNull();
    act(() => root?.unmount());
    await open(answer(FACULTY), answer(FACULTY), "saved", { readOnly: true });
    expect(section()!.querySelector("button")).toBeNull();
  });

  // Nothing that is not the work's own rule may show, whichever read is missing.
  const SAMPLE = /Primjer|ogledn|Promijeni profil|metoda istraživanja/u;
  const PENDING = new Promise<never>(() => undefined);
  const shown = () => document.querySelector("dialog")!.textContent!;
  it.each([
    ["the rules the work follows", { readWork: () => PENDING }], ["their values", { readFormat: () => PENDING }],
  ])("only says that it is loading while %s are on their way", async (_name, props) => {
    await open(answer(FACULTY), undefined, "saved", { waits: true, ...props });
    expect(document.querySelector("[data-rules=loading]")!.textContent).toBe(rulesHr.facultyRules.loading);
    expect(section()).toBeNull();
    expect(document.querySelector("[data-rule-line], [data-real-rules], [data-rules-unavailable]")).toBeNull();
    expect(shown()).not.toMatch(SAMPLE);
  });
  it.each([
    ["the rules the work follows", { readWork: async () => ({ kind: "unavailable" }) }],
    ["their values", { readFormat: async () => ({ kind: "unavailable" }) }],
  ])("says that the rules are not available when the read of %s fails, and names no rule", async (_name, props) => {
    await open(answer(FACULTY), undefined, "saved", { waits: true, ...props });
    expect(document.querySelector("[data-rules-unavailable] [role=alert]")!.textContent).toBe("Pravila trenutačno nisu dostupna.");
    expect(document.querySelector("[data-rule-line]")).toBeNull();
    expect(shown()).not.toMatch(SAMPLE);
  });
  it("does not call the rules confirmed while their values are not available, and shows only what is known", async () => {
    await open(answer(FACULTY), undefined, "saved", { readFormat: async () => ({ kind: "unavailable" }), readReal: async () => ({ wordRange: { min: 100, max: 3000 }, enabledChecks: null }) });
    const parts = [...section()!.children].map((el) => el.textContent);
    expect(parts[0]).toContain("Fakultet strojarstva i brodogradnje");
    expect(parts[1]).toContain("Pravila trenutačno nisu dostupna.");
    expect(parts[1]).toContain("Pokušaj ponovno");
    expect(parts[2]).toContain(t.free);
    expect(parts[2]).toContain(t.other);
    expect(shown()).not.toContain(t.confirmed);
    expect(shown()).not.toContain(t.source.faculty);
    expect(shown()).not.toContain(rulesHr.lines.unavailable);
    expect([...document.querySelectorAll("[data-real-rules] li")].map((row) => row.textContent)).toEqual([expect.stringContaining("3000")]);
    expect(shown()).toContain(rulesHr.before.title);
  });
  it("names no faculty when the rules did not come and their faculty is not known", async () => {
    await open(answer({ ...FACULTY, profileId: "nepoznat-profil" }), undefined, "saved", { readFormat: async () => ({ kind: "unavailable" }) });
    expect(shown()).not.toContain("nepoznat-profil");
    expect(document.querySelector("[data-rules-unavailable]")).not.toBeNull();
  });
  // D-339: today's rules never stand for those of the submission.
  const kept = (profileId: string | null) => async (): Promise<RulesRead> =>
    ({ kind: "ready", rules: BASE, faculty: profileId ? { profileId, packageVersion: "1.0.0", citationStyle: "apa", rules: [] } : null });
  it.each([
    ["recorded nothing", { source: null, reason: null }, t.submittedUnrecorded, false],
    ["followed general rules", { source: "none", reason: "free" }, t.submittedGeneral, true],
    ["could not determine them", { source: null, reason: "not_computed" }, t.submittedWithoutRules, true],
  ])("says so for a submission that %s, with nothing to retry and no rules of today", async (_name, submitted, says, general) => {
    await open(answer(FACULTY, { submitted }), undefined, "saved", { readFormat: kept(null) });
    expect(section()!.textContent).toContain(says);
    expect(section()!.textContent!.includes(t.general)).toBe(general);
    expect(shown()).not.toContain("Fakultet strojarstva");
    expect(shown()).not.toContain(t.confirmed);
    expect(document.querySelector("[data-rules-unavailable], [data-rule-line]")).toBeNull();
    expect(section()!.querySelector("button")).toBeNull();
  });
  it("names the faculty a submission recorded, not the one whose rules hold today", async () => {
    await open(answer(FACULTY, { submitted: { source: "student", reason: null } }), undefined, "saved", { readFormat: kept("effectus-seminarski") });
    expect(section()!.textContent).toContain("EFFECTUS");
    expect(section()!.textContent).toContain(t.source.student);
    expect(shown()).not.toContain("Fakultet strojarstva");
    expect(document.querySelector("[data-rule-line]")).not.toBeNull();
  });
  it("offers to ask again when a submission recorded rules whose values did not come", async () => {
    await open(answer(FACULTY, { submitted: { source: "faculty", reason: null } }), undefined, "saved", { readFormat: kept(null) });
    expect(document.querySelector("[data-rules-unavailable]")).not.toBeNull();
    expect(shown()).not.toContain("Fakultet strojarstva");
  });
  it("asks again on 'Pokušaj ponovno' and then shows the rules", async () => {
    let fails = true;
    const read = vi.fn(async (): Promise<WorkRulesRead> => (fails ? { kind: "unavailable" } : { kind: "ready", rules: workRulesOf(answer(none("no_profile")))! }));
    const { readFormat } = await open(answer(FACULTY), undefined, "saved", { waits: true, readWork: read });
    fails = false;
    await click("Pokušaj ponovno");
    await vi.waitFor(() => expect(section()!.textContent).toContain(t.reason.no_profile));
    expect(read).toHaveBeenCalledTimes(2);
    expect(readFormat).toHaveBeenCalledTimes(2);
    expect(document.querySelector("[data-rules-unavailable]")).toBeNull();
  });
  it("takes a server that does not say which rules hold as rules that are not available", async () => {
    await open({ mode: "unit", profileId: null });
    expect(section()).toBeNull();
    expect(document.querySelector("[data-rules-unavailable]")).not.toBeNull();
    expect(shown()).not.toMatch(SAMPLE);
  });
});
