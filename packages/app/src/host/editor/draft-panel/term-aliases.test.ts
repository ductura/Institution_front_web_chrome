// ED-D-POJMOVNIK: other names (aliases) of a glossary term, as SRV #1316 keeps them. Invented terms only.
import { describe, expect, it } from "vitest";

import { aliasesFromText, EMPTY_PLAN, MAX_ALIASES, MAX_TERM_LENGTH, mergePlan, planBody, planFromServer, samePlan, withTerm, type DraftPlan, type PlanTerm } from "./draft-model";
import { createApi } from "../../../../../../src/client/api";
import { createPlanApi, type Connect } from "./plan-api";
import { mergeVersionedPlan } from "./plan-sync";

const entry = (term: string, aliases?: string[]): PlanTerm => ({ term, definition: "izmišljeno objašnjenje", kind: "term", ...(aliases ? { aliases } : {}) });
const plan = (...terms: PlanTerm[]): DraftPlan => ({ ...EMPTY_PLAN, terms });

describe("reading other names", () => {
  it("keeps the strings the server sent and leaves a term without them as before", () => {
    const read = planFromServer({ terms: [
      { term: "Izmišljeni pojam", definition: "d", kind: "term", aliases: ["Izmišljeni naziv", 3, "", "Drugi izmišljeni naziv"] },
      { term: "IP", definition: "d", kind: "abbreviation" },
      { term: "Treći", definition: "d", kind: "term", aliases: [] },
    ] });
    expect(read.terms[0]!.aliases).toEqual(["Izmišljeni naziv", "Drugi izmišljeni naziv"]);
    expect(read.terms[1]).not.toHaveProperty("aliases");
    expect(read.terms[2]).not.toHaveProperty("aliases");
  });
});

describe("the body sent to the server", () => {
  it("sends other names only when there are some, cleaned to the term's limit", () => {
    const body = planBody(plan(entry("Prvi", ["  drugi  ", "x".repeat(MAX_TERM_LENGTH + 5)]), entry("Treći", [])));
    expect(body.terms[0]!.aliases).toEqual(["drugi", "x".repeat(MAX_TERM_LENGTH)]);
    expect(body.terms[1]).not.toHaveProperty("aliases");
  });

  it("never repeats a name in the whole glossary, case aside", () => {
    const body = planBody(plan(entry("Prvi", ["prvi", "Drugi", "DRUGI", "treći", "četvrti"]), entry("Treći", ["Drugi", "peti"])));
    expect(body.terms[0]!.aliases).toEqual(["Drugi", "četvrti"]);
    expect(body.terms[1]!.aliases).toEqual(["peti"]);
  });

  it("keeps at most the server's number of other names", () => {
    const many = Array.from({ length: MAX_ALIASES + 3 }, (_, i) => `naziv ${i}`);
    expect(planBody(plan(entry("Prvi", many))).terms[0]!.aliases).toHaveLength(MAX_ALIASES);
  });

  it("goes out through the generated client to work.plan.state.put with the other names", async () => {
    const sent: { url: string; body: unknown }[] = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      sent.push({ url: String(input), body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify({ code: "unavailable" }), { status: 503, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    const connect = (() => createApi({ baseUrl: "https://izmisljeni.example", fetchImpl })) as unknown as Connect;
    await createPlanApi(connect).write("d", plan(entry("Izmišljeni pojam", ["Izmišljeni naziv"])), "0");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toContain("/d/");
    expect((sent[0]!.body as { terms: PlanTerm[] }).terms[0]!.aliases).toEqual(["Izmišljeni naziv"]);
  });
});

describe("changing other names", () => {
  it("reads the student's comma list", () => {
    expect(aliasesFromText(" leksik, ,vokabular ,")).toEqual(["leksik", "vokabular"]);
  });

  it("adds them with the term and replaces them when the term is written again", () => {
    const once = withTerm(EMPTY_PLAN, entry("Rječnik", ["leksik"]));
    expect(once.terms[0]!.aliases).toEqual(["leksik"]);
    const again = withTerm(once, entry("rječnik", []));
    expect(again.terms).toHaveLength(1);
    expect(again.terms[0]).not.toHaveProperty("aliases");
  });

  it("counts a change of other names as a change of the plan", () => {
    expect(samePlan(plan(entry("Prvi", ["a"])), plan(entry("Prvi", ["b"])))).toBe(false);
    expect(samePlan(plan(entry("Prvi", [])), plan(entry("Prvi")))).toBe(true);
  });

  it("merges a change of other names made here over the plan saved elsewhere", () => {
    const base = plan(entry("Prvi", ["a"]));
    const local = plan(entry("Prvi", ["b"]));
    expect(mergePlan(base, local, base).terms[0]!.aliases).toEqual(["b"]);
    const versioned = mergeVersionedPlan(base, local, plan(entry("Prvi", ["c"])));
    expect(versioned.conflicts).toHaveLength(1);
    expect(versioned.conflicts[0]!.mine).toContain("ne koristiti: b");
  });
});
