import { describe, expect, it, vi } from "vitest";

import { seesLine } from "./SubmissionRules";
import { applyRules, bodyExtras, defaultChoices, groupsMissing, readGroups, readRules, setDeclarationRequired, setLateRule, setLateSubmission, setWithdrawal, type Call } from "./rules";

const ok = (body: unknown) => ({ ok: true, status: 200, body });
const callOf = (answer: (id: string, input: { body?: unknown }) => unknown) =>
  vi.fn(async (id: string, input: { body?: unknown }) => answer(id, input)) as unknown as Call & ReturnType<typeof vi.fn>;

describe("groups and extra create fields (NZ-3)", () => {
  it("reads the groups, and a failed read is unavailable, never an empty list", async () => {
    const good = callOf(() => ok({ groups: [{ id: "g1", name: "A", teachers: [], students: 3 }, { id: "g2", name: "B", teachers: [], students: 2 }] }));
    expect(await readGroups(good, "c1")).toEqual({ kind: "ready", groups: [{ id: "g1", name: "A" }, { id: "g2", name: "B" }] });
    expect(await readGroups(callOf(() => ({ ok: false, status: 503, code: "unavailable" })), "c1")).toEqual({ kind: "unavailable" });
    expect(await readGroups(callOf(() => { throw new Error("x"); }), "c1")).toEqual({ kind: "unavailable" });
    const twice = callOf(() => ok({ groups: [{ id: "g1", name: "A" }, { id: "g1", name: "B" }] }));
    expect(await readGroups(twice, "c1")).toEqual({ kind: "unavailable" });
  });

  it("sends groupIds only when groups are read and ticked; tools and summary always as booleans", () => {
    expect(bodyExtras(defaultChoices)).toEqual({ externalToolsAllowed: true, aiSummaryOnly: false });
    expect(bodyExtras({ ...defaultChoices, groupIds: ["g1"], externalTools: false, summaryOnly: true }, 2))
      .toEqual({ groupIds: ["g1"], externalToolsAllowed: false, aiSummaryOnly: true });
  });

  it("leaves groupIds out when every group is ticked, so a course with more than 20 groups still publishes", () => {
    expect(bodyExtras({ ...defaultChoices, groupIds: ["g1", "g2"] }, 2)).toEqual({ externalToolsAllowed: true, aiSummaryOnly: false });
    const many = Array.from({ length: 25 }, (_, i) => `g${i}`);
    expect(bodyExtras({ ...defaultChoices, groupIds: many }, 25)).not.toHaveProperty("groupIds");
    // A narrowed list is never dropped: past the contract maximum the server refuses it, the assignment is not widened.
    expect(bodyExtras({ ...defaultChoices, groupIds: many.slice(0, 21) }, 25)).toHaveProperty("groupIds");
  });

  it("asks for at least one group only when the course has groups", () => {
    const ready = { kind: "ready", groups: [{ id: "g1", name: "A" }] } as const;
    expect(groupsMissing(ready, { ...defaultChoices, groupIds: [] })).toBe(true);
    expect(groupsMissing(ready, { ...defaultChoices, groupIds: ["g1"] })).toBe(false);
    expect(groupsMissing({ kind: "ready", groups: [] }, { ...defaultChoices, groupIds: [] })).toBe(false);
    expect(groupsMissing({ kind: "unavailable" }, defaultChoices)).toBe(false);
    expect(groupsMissing(null, defaultChoices)).toBe(false);
  });
});

describe("submission rules switches (NZ-4)", () => {
  it("counts a switch as set only when the answer repeats the value sent (B-6)", async () => {
    expect(await setWithdrawal(callOf((_id, i) => ok({ allowed: (i.body as { allowed: boolean }).allowed, changedAt: null })), "a1", false)).toBe("set");
    expect(await setWithdrawal(callOf(() => ok({ allowed: true, changedAt: null })), "a1", false)).toBe("unconfirmed");
    expect(await setWithdrawal(callOf(() => ({ ok: false, status: 401, code: "unauthorized" })), "a1", false)).toBe("signedOut");
    expect(await setDeclarationRequired(callOf(() => ok({ required: false, changedAt: null })), "a1", false)).toBe("set");
    expect(await setDeclarationRequired(callOf(() => { throw new Error("x"); }), "a1", false)).toBe("unconfirmed");
  });

  it("writes the declaration choice after creation even when the form default is unchanged", async () => {
    const call = callOf((id, i) => ok(id.includes("withdrawal") ? { allowed: (i.body as { allowed: boolean }).allowed, changedAt: null } : { required: (i.body as { required: boolean }).required, changedAt: null }));
    expect(await applyRules(call, "a1", defaultChoices)).toEqual([]);
    expect(call).toHaveBeenCalledExactlyOnceWith("teacher.declaration-required.put", expect.objectContaining({ body: { required: true } }));
    expect(await applyRules(call, "a1", { ...defaultChoices, withdrawal: false })).toEqual([]);
    expect(call).toHaveBeenCalledTimes(3);
    expect(await applyRules(call, "a1", { ...defaultChoices, declarationRequired: false })).toEqual([]);
    expect(call).toHaveBeenLastCalledWith("teacher.declaration-required.put", expect.objectContaining({ body: { required: false } }));
    const failing = callOf(() => ({ ok: false, status: 503, code: "unavailable" }));
    expect(await applyRules(failing, "a1", { ...defaultChoices, withdrawal: false, declarationRequired: false })).toEqual(["withdrawalUnconfirmed", "declarationUnconfirmed"]);
    const refused = callOf(() => ({ ok: false, status: 429, code: "too_many_requests" }));
    expect(await applyRules(refused, "a1", { ...defaultChoices, withdrawal: false, declarationRequired: false })).toEqual(["withdrawal", "declaration"]);
  });

  it("names a declaration the institution's form keeps required, only for the server's own 422 to turning it off", async () => {
    const refusing = (status: number, code: string) => callOf(() => ({ ok: false, status, code }));
    expect(await setDeclarationRequired(refusing(422, "invalid_input"), "a1", false)).toBe("mandatory");
    expect(await setDeclarationRequired(refusing(422, "invalid_input"), "a1", true)).toBe("failed");
    expect(await setDeclarationRequired(refusing(422, "unexpected"), "a1", false)).toBe("failed");
    expect(await setDeclarationRequired(refusing(404, "not_found"), "a1", false)).toBe("failed");
    expect(await applyRules(refusing(422, "invalid_input"), "a1", { ...defaultChoices, declarationRequired: false })).toEqual(["declarationMandatory"]);
    expect(await applyRules(refusing(422, "invalid_input"), "a1", defaultChoices)).toEqual(["declaration"]);
  });

  it("sets the choice alone through institution.assignment-late-submission.put (F4-NAS-R01)", async () => {
    const echo = callOf((_id, i) => ok({ lateSubmissionAllowed: (i.body as { lateSubmissionAllowed: boolean }).lateSubmissionAllowed }));
    expect(await setLateSubmission(echo, "a1", false)).toBe("set");
    expect(echo).toHaveBeenCalledWith("institution.assignment-late-submission.put", { params: { assignmentId: "a1" }, query: undefined, body: { lateSubmissionAllowed: false } });
    expect(await setLateSubmission(callOf(() => ok({ lateSubmissionAllowed: true })), "a1", false)).toBe("unconfirmed");
    expect(await setLateSubmission(callOf(() => ({ ok: false, status: 401, code: "unauthorized" })), "a1", false)).toBe("signedOut");
    expect(await setLateSubmission(callOf(() => ({ ok: false, status: 404, code: "not_found" })), "a1", false)).toBe("failed");
    expect(await setLateSubmission(callOf(() => { throw new Error("x"); }), "a1", false)).toBe("unconfirmed");
  });

  type LateBody = { lateSubmissionAllowed: boolean; consequence: string | null };
  const RULE_PUT = "teacher.assignment-late-rule.put";
  const OLD_PUT = "institution.assignment-late-submission.put";
  const missing = { ok: false, status: 404, code: "not_found" };
  const kept = (_id: string, i: { body?: unknown }) => ok({ ...(i.body as LateBody), setAt: "2026-12-30T10:00:00.000Z" });

  it("5-M21: sets the late rule with its consequence in one write, only when it is not the server's default", async () => {
    const call = callOf((id, i) => id.includes("declaration") ? ok({ required: true, changedAt: null }) : kept(id, i));
    expect(await applyRules(call, "a1", defaultChoices)).toEqual([]);
    expect(call).toHaveBeenCalledTimes(1);
    expect(await applyRules(call, "a1", { ...defaultChoices, lateConsequence: " \u200b\n " })).toEqual([]);
    expect(call).toHaveBeenCalledTimes(2);
    expect(await applyRules(call, "a1", { ...defaultChoices, lateAllowed: false })).toEqual([]);
    expect(call).toHaveBeenCalledWith(RULE_PUT, { params: { assignmentId: "a1" }, query: undefined, body: { lateSubmissionAllowed: false, consequence: null } });
    expect(call).toHaveBeenCalledTimes(4);
    expect(await applyRules(call, "a1", { ...defaultChoices, lateConsequence: "  Najviše dovoljan.\n" })).toEqual([]);
    expect(call).toHaveBeenCalledWith(RULE_PUT, { params: { assignmentId: "a1" }, query: undefined, body: { lateSubmissionAllowed: true, consequence: "Najviše dovoljan." } });
    const failing = callOf((id) => id.includes("declaration") ? ok({ required: true, changedAt: null }) : { ok: false, status: 503, code: "unavailable" });
    expect(await applyRules(failing, "a1", { ...defaultChoices, lateAllowed: false })).toEqual(["lateUnconfirmed"]);
  });

  it("5-M21: a consequence is never sent beside a forbidden late submission", async () => {
    const call = callOf(kept);
    expect(await setLateRule(call, "a1", { lateAllowed: false, lateConsequence: "Najviše dovoljan." })).toBe("set");
    expect(call).toHaveBeenCalledExactlyOnceWith(RULE_PUT, expect.objectContaining({ body: { lateSubmissionAllowed: false, consequence: null } }));
  });

  it("5-M21: the rule is set only when the answer repeats the choice and the consequence", async () => {
    const rule = { lateAllowed: true, lateConsequence: "Najviše dovoljan." };
    const set = (answer: () => unknown) => setLateRule(callOf(answer), "a1", rule);
    expect(await set(() => ok({ lateSubmissionAllowed: true, consequence: "Drugo.", setAt: "2026-10-01T08:00:00.000Z" }))).toBe("unconfirmed");
    expect(await set(() => ok({ lateSubmissionAllowed: false, consequence: "Najviše dovoljan.", setAt: "2026-10-01T08:00:00.000Z" }))).toBe("unconfirmed");
    expect(await set(() => { throw new Error("x"); })).toBe("unconfirmed");
    expect(await set(() => ({ ok: false, status: 503, code: "unavailable" }))).toBe("unconfirmed");
    expect(await set(() => ({ ok: false, status: 401, code: "unauthorized" }))).toBe("signedOut");
    expect(await set(() => ({ ok: false, status: 422, code: "invalid_input" }))).toBe("failed");
  });

  it("5-M21: an older server keeps the choice alone; a consequence it cannot keep is said to have failed", async () => {
    const older = callOf((id, i) => (id === OLD_PUT ? ok({ lateSubmissionAllowed: (i.body as LateBody).lateSubmissionAllowed }) : missing));
    expect(await setLateRule(older, "a1", { lateAllowed: false, lateConsequence: "" })).toBe("set");
    expect(older).toHaveBeenLastCalledWith(OLD_PUT, expect.objectContaining({ body: { lateSubmissionAllowed: false } }));
    older.mockClear();
    expect(await setLateRule(older, "a1", { lateAllowed: true, lateConsequence: "Najviše dovoljan." })).toBe("failed");
    expect(older).toHaveBeenCalledTimes(1);
  });

  it("reads both switches, and either failing is unavailable", async () => {
    const both = callOf((id) => ok(id.includes("withdrawal") ? { allowed: false, changedAt: null } : { required: true, changedAt: null }));
    expect(await readRules(both, "a1")).toEqual({ kind: "ready", rules: { withdrawal: false, declarationRequired: true } });
    const half = callOf((id) => (id.includes("withdrawal") ? ok({ allowed: true, changedAt: null }) : { ok: false, status: 503, code: "unavailable" }));
    expect(await readRules(half, "a1")).toEqual({ kind: "unavailable" });
    expect(await readRules(callOf(() => ({ ok: false, status: 401, code: "unauthorized" })), "a1")).toEqual({ kind: "signedOut" });
  });

  const RULE_GET = "teacher.assignment-late-rule.get";
  const OLD_GET = "teacher.assignment-late-submission.get";
  const readWith = (late: (id: string) => unknown) => callOf((id) => id === RULE_GET || id === OLD_GET ? late(id)
    : ok(id.includes("withdrawal") ? { allowed: true, changedAt: null } : { required: false, changedAt: null }));
  const asked = (call: ReturnType<typeof readWith>, id: string) => call.mock.calls.filter(([route]) => route === id).length;

  it("5-M21: reads the late rule with its consequence; a failed late read leaves only that rule unknown (F4-NAS-R01)", async () => {
    const known = readWith(() => ok({ lateSubmissionAllowed: true, consequence: "Najviše dovoljan.", setAt: "2026-10-01T08:00:00.000Z" }));
    expect(await readRules(known, "a1")).toEqual({ kind: "ready", rules: { withdrawal: true, declarationRequired: false, lateAllowed: true, lateConsequence: "Najviše dovoljan." } });
    expect(known).toHaveBeenCalledWith(RULE_GET, { params: { assignmentId: "a1" }, query: undefined, body: undefined });
    expect(asked(known, OLD_GET)).toBe(0);
    const plain = await readRules(readWith(() => ok({ lateSubmissionAllowed: false, consequence: null, setAt: "2026-10-01T08:00:00.000Z" })), "a1");
    expect(plain).toEqual({ kind: "ready", rules: { withdrawal: true, declarationRequired: false, lateAllowed: false, lateConsequence: "" } });
    // Not an older server: the choice alone would hide a consequence the next save would then erase.
    for (const late of [() => ({ ok: false, status: 503, code: "unavailable" }), () => ({ ok: false, status: 403, code: "forbidden" }), () => { throw new Error("x"); }, () => ok({})]) {
      const call = readWith(late);
      const result = await readRules(call, "a1");
      expect(result).toEqual({ kind: "ready", rules: { withdrawal: true, declarationRequired: false } });
      expect(result.kind === "ready" && "lateAllowed" in result.rules).toBe(false);
      expect(asked(call, OLD_GET)).toBe(0);
    }
    expect(await readRules(readWith(() => ({ ok: false, status: 401, code: "unauthorized" })), "a1")).toEqual({ kind: "signedOut" });
  });

  it("5-M21: an older server (404) still answers the choice, without a consequence", async () => {
    const older = (answer: () => unknown) => readWith((id) => (id === RULE_GET ? missing : answer()));
    const known = older(() => ok({ lateSubmissionAllowed: false }));
    const result = await readRules(known, "a1");
    expect(result).toEqual({ kind: "ready", rules: { withdrawal: true, declarationRequired: false, lateAllowed: false } });
    expect(result.kind === "ready" && "lateConsequence" in result.rules).toBe(false);
    expect(known).toHaveBeenCalledWith(OLD_GET, { params: { assignmentId: "a1" }, query: undefined, body: undefined });
    for (const late of [() => ({ ok: false, status: 503, code: "unavailable" }), () => missing, () => { throw new Error("x"); }, () => ok({})]) {
      const unknown = await readRules(older(late), "a1");
      expect(unknown.kind === "ready" && "lateAllowed" in unknown.rules).toBe(false);
    }
    expect(await readRules(older(() => ({ ok: false, status: 401, code: "unauthorized" })), "a1")).toEqual({ kind: "signedOut" });
  });

  it("tells the student's view in the prototype wording", () => {
    expect(seesLine({ withdrawal: false, declarationRequired: false })).toBe("Student na koraku predaje vidi: predaju ne može povući; izjavu ne mora ispuniti.");
    expect(seesLine({ withdrawal: false, declarationRequired: false, lateAllowed: false }))
      .toBe("Student na koraku predaje vidi: nakon roka ne može predati; predaju ne može povući; izjavu ne mora ispuniti.");
  });
});
