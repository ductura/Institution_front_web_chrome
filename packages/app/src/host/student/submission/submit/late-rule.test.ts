// @vitest-environment jsdom
// 5-M21: the student reads the rule for a submission after the deadline before it passes. Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import LateRuleOf, { LateRuleLines } from "./LateRule";
import { readLateRule, type LateRule } from "./late-rule";
import { submitText } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const t = submitText.lateRule;
const TEXT = "Najviša ocjena je dobar.\nDogovor na konzultacijama.";
const NEW = "student.assignment-late-rule.get";
const OLD = "student.assignment-late-submission.get";
const POINTS = "student.assignment-points-rule.get";
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const no = (status: number) => ({ ok: false, status, code: "x" });
const off = { [POINTS]: ok({ lateDeduction: null, lateDeductionSetAt: null }) };
const server = (answers: Record<string, unknown>) => vi.fn(async (id: string, _input: unknown) => {
  if (!(id in answers)) throw new Error(`unexpected ${id}`);
  return answers[id];
});
const read = (api: ReturnType<typeof server>) => readLateRule("a1", api as never);

describe("reading the rule", () => {
  it("takes the choice and the consequence of the assignment", async () => {
    const api = server({ ...off, [NEW]: ok({ lateSubmissionAllowed: true, consequence: TEXT, setAt: "2026-10-01T08:00:00.000Z" }) });
    expect(await read(api)).toEqual({ kind: "ready", allowed: true, consequence: TEXT });
    expect(api.mock.calls.map(([id]) => id)).toEqual([NEW, POINTS]);
    expect(api).toHaveBeenCalledWith(NEW, { params: { assignmentId: "a1" }, query: undefined, body: undefined });
    expect(await read(server({ [NEW]: ok({ lateSubmissionAllowed: false, consequence: null, setAt: "2026-10-01T08:00:00.000Z" }) }))).toEqual({ kind: "ready", allowed: false, consequence: null });
  });

  it("an older server (404) still answers the choice", async () => {
    expect(await read(server({ [NEW]: no(404), [OLD]: ok({ lateSubmissionAllowed: false }) }))).toEqual({ kind: "ready", allowed: false, consequence: null });
    expect(await read(server({ [NEW]: no(404), [OLD]: no(404) }))).toEqual({ kind: "unavailable" });
    expect(await read(server({ [NEW]: no(404), [OLD]: no(401) }))).toEqual({ kind: "signedOut" });
  });

  it("a failed read is never a rule, and an ended session is told apart", async () => {
    // Without an answer for the older route, asking it would throw: only a 404 may ask it.
    const failing = server({ [NEW]: no(503) });
    expect(await read(failing)).toEqual({ kind: "unavailable" });
    expect(failing).toHaveBeenCalledTimes(1);
    expect(await read(server({}))).toEqual({ kind: "unavailable" });
    expect(await read(server({ [NEW]: ok({}) }))).toEqual({ kind: "unavailable" });
    expect(await read(server({ [NEW]: no(401) }))).toEqual({ kind: "signedOut" });
  });
});

describe("the deduction the teacher switched on (OC-45)", () => {
  const late = ok({ lateSubmissionAllowed: true, consequence: null, setAt: "2026-10-01T08:00:00.000Z" });
  const plain = { kind: "ready", allowed: true, consequence: null };

  it("is said in words before submitting", async () => {
    const rule = ok({ lateDeduction: { kind: "per_day", percent: 10 }, lateDeductionSetAt: "2026-10-01T08:00:00.000Z" });
    const found = await read(server({ [NEW]: late, [POINTS]: rule }));
    expect(found).toEqual({ ...plain, deduction: "Za svaki započeti dan kašnjenja bodovi se umanjuju za 10 %, najviše 100 %." });
  });

  it("adds nothing when off or on a server without the route, and a failed read is no rule", async () => {
    expect(await read(server({ [NEW]: late, ...off }))).toEqual(plain);
    expect(await read(server({ [NEW]: late, [POINTS]: no(404) }))).toEqual(plain);
    expect(await read(server({ [NEW]: late, [POINTS]: no(503) }))).toEqual({ kind: "unavailable" });
  });
});

describe("showing the rule", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });
  async function lines(element: Parameters<Root["render"]>[0]) {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root!.render(element); });
    return [...host.querySelectorAll("[data-late-rule]")].map((el) => [el.getAttribute("data-late-rule"), el.textContent]);
  }
  const shown = (rule: LateRule | null, past = false) => lines(h(LateRuleLines, { rule, past }));
  const allowed: LateRule = { kind: "ready", allowed: true, consequence: TEXT };

  it("says before the deadline whether a late submission is taken and what it leads to", async () => {
    expect(await shown(allowed)).toEqual([["allowed", t.allowed], ["consequence", `${t.consequence} ${TEXT}`]]);
    expect(await shown({ kind: "ready", allowed: true, consequence: null })).toEqual([["allowed", t.allowed]]);
    expect(await shown({ kind: "ready", allowed: false, consequence: null })).toEqual([["denied", t.denied]]);
  });

  it("shows the deduction with who confirms it, also after the deadline", async () => {
    const rule: LateRule = { kind: "ready", allowed: true, consequence: null, deduction: "Umanjenje." };
    expect(await shown(rule)).toEqual([["allowed", t.allowed], ["deduction", "Umanjenje. Umanjenje i ocjenu potvrđuje nastavnik."]]);
    expect(await shown(rule, true)).toEqual([["deduction", "Umanjenje. Umanjenje i ocjenu potvrđuje nastavnik."]]);
  });

  it("never names a consequence where nothing may be late, and after the deadline adds only the consequence", async () => {
    expect(await shown({ kind: "ready", allowed: false, consequence: TEXT })).toEqual([["denied", t.denied]]);
    expect(await shown(allowed, true)).toEqual([["consequence", `${t.consequence} ${TEXT}`]]);
    expect(await shown({ kind: "ready", allowed: false, consequence: null }, true)).toEqual([]);
  });

  it("says a failed read, and nothing while it is read or when the session ended", async () => {
    expect(await shown({ kind: "unavailable" })).toEqual([["unavailable", t.unavailable]]);
    expect(await shown(null)).toEqual([]);
    expect(await shown({ kind: "signedOut" })).toEqual([]);
  });

  it("reads the rule of the assignment it stands on, and a rejected read is a failed one", async () => {
    const reader = vi.fn(async () => allowed);
    expect(await lines(h(LateRuleOf, { assignmentId: "a1", read: reader }))).toHaveLength(2);
    expect(reader).toHaveBeenCalledExactlyOnceWith("a1");
    const broken = async () => { throw new Error("x"); };
    expect(await lines(h(LateRuleOf, { assignmentId: "a1", read: broken }))).toEqual([["unavailable", t.unavailable]]);
  });
});
