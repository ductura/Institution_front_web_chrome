import { describe, expect, it } from "vitest";

import type { ExistenceCall, ExistenceRead } from "./contract";
import { existenceCellHtml, RETRACTION_BADGE } from "./lekta-existence.mjs";
import { existenceHr as t } from "./messages.hr";
import { checkLiterature, MAX_QUERIES, stateCounts, stateOf, type ReferenceState } from "./model";

const person = (family: string) => ({ kind: "person", family, given: "Ana" });
const book = (id: string, title: string, extra: Record<string, unknown> = {}) => ({ id, raw: { id, type: "book", title, year: 2020, authors: [person("Horvat")], ...extra } });
const RETRACTED = { kind: "retracted", source: "Crossref", noticeDoi: "10.5555/obavijest.1", date: "2024-02-01" } as const;

type Body = Record<string, unknown>;
function fake(byTitle: Record<string, Body | number>, seen: string[] = []) {
  return (async (_id: string, input: { query: { title: string } }) => {
    seen.push(input.query.title);
    const a = byTitle[input.query.title];
    if (typeof a === "number") return { ok: false, status: a };
    return a ? { ok: true, status: 200, body: a } : { ok: false, status: 503 };
  }) as unknown as ExistenceCall;
}

describe("stateOf", () => {
  it("turns each verdict into a state and any failure into unchecked", () => {
    expect(stateOf({ kind: "answer", verdict: "found", matchedTitle: "N", retraction: RETRACTED })).toEqual({ kind: "found", matchedTitle: "N", retraction: RETRACTED });
    expect(stateOf({ kind: "answer", verdict: "weak" })).toEqual({ kind: "weak", matchedTitle: null });
    expect(stateOf({ kind: "answer", verdict: "not-found", retraction: RETRACTED })).toEqual({ kind: "notFound" });
    expect(stateOf({ kind: "answer", verdict: "not-indexed" })).toEqual({ kind: "notIndexed" });
    expect(stateOf({ kind: "unavailable" })).toEqual({ kind: "unchecked" });
  });

  // "Lekta uzvodno": the row rule is Lekta's existenceCellHtml; the state must show exactly what that cell shows.
  it("shows a retraction and a matched title exactly where Lekta's cell does", () => {
    const esc = (s: string) => s;
    for (const verdict of ["found", "weak", "not-found", "not-indexed"] as const) {
      for (const retraction of [undefined, RETRACTED, { ...RETRACTED, kind: "partial" as const }, { ...RETRACTED, kind: "concern" as const }]) {
        const read: ExistenceRead = { kind: "answer", verdict, matchedTitle: "Ogledni naslov", ...(retraction ? { retraction } : {}) };
        const state = stateOf(read);
        const cell = existenceCellHtml({ verdict, matchedTitle: "Ogledni naslov", ...(retraction ? { retraction } : {}) }, esc);
        const lektaShowsRetraction = retraction !== undefined && cell.includes(RETRACTION_BADGE[retraction.kind].text);
        expect(state.kind === "found" && state.retraction !== null, `${verdict}/${retraction?.kind}`).toBe(lektaShowsRetraction);
        const title = state.kind === "found" || state.kind === "weak" ? state.matchedTitle : null;
        expect(title !== null, verdict).toBe(cell.includes("Ogledni naslov"));
      }
    }
  });
});

describe("checkLiterature", () => {
  it("gives each source its state, asks each distinct query once and skips web pages", async () => {
    const seen: string[] = [];
    const call = fake({ A: { verdict: "found", matchedTitle: "A" }, B: { verdict: "not-found" }, C: { verdict: "not-indexed" } }, seen);
    const sources = [
      book("s1", "A"), book("s2", "B"), book("s3", "C"), book("s4", "A"), book("s5", "D"),
      { id: "s6", raw: { id: "s6", type: "web", title: "Stranica", year: 2024, url: "https://example.org" } },
      { id: "s7", raw: { id: "s7", type: "book", year: 2024 } },
    ];
    const check = await checkLiterature(sources, call);
    expect(check.kind).toBe("done");
    if (check.kind !== "done") return;
    expect(Object.fromEntries(check.states)).toEqual({
      s1: { kind: "found", matchedTitle: "A", retraction: null }, s2: { kind: "notFound" }, s3: { kind: "notIndexed" },
      s4: { kind: "found", matchedTitle: "A", retraction: null }, s5: { kind: "unchecked" }, s6: { kind: "web" }, s7: { kind: "unchecked" },
    });
    expect(seen).toEqual(["A", "B", "C", "D"]);
  });

  it("keeps answers between checks but asks a failed read again", async () => {
    const memo = new Map<string, ExistenceRead>();
    const seen: string[] = [];
    await checkLiterature([book("s1", "A"), book("s2", "D")], fake({ A: { verdict: "weak" } }, seen), { memo });
    await checkLiterature([book("s1", "A"), book("s2", "D")], fake({ A: { verdict: "weak" }, D: { verdict: "found" } }, seen), { memo });
    expect(seen).toEqual(["A", "D", "D"]);
  });

  it("stops at a session that ended and at an aborted signal", async () => {
    const seen: string[] = [];
    expect(await checkLiterature([book("s1", "A"), book("s2", "B")], fake({ A: 401 }, seen))).toEqual({ kind: "signedOut" });
    expect(seen).toEqual(["A"]);
    const stop = new AbortController();
    stop.abort();
    expect(await checkLiterature([book("s1", "A")], fake({}), { signal: stop.signal })).toEqual({ kind: "stopped" });
  });

  it("asks at most MAX_QUERIES distinct queries and leaves the rest unchecked", async () => {
    const seen: string[] = [];
    const sources = Array.from({ length: MAX_QUERIES + 3 }, (_, i) => book(`s${i}`, `T${i}`));
    const answers = Object.fromEntries(sources.map((s) => [s.raw.title, { verdict: "found" }]));
    const check = await checkLiterature(sources, fake(answers, seen));
    expect(seen).toHaveLength(MAX_QUERIES);
    if (check.kind !== "done") throw new Error(check.kind);
    expect(check.states.get(`s${MAX_QUERIES}`)).toEqual({ kind: "unchecked" });
  });
});

describe("counts and words", () => {
  const states = new Map<string, ReferenceState>([
    ["a", { kind: "found", matchedTitle: null, retraction: RETRACTED }], ["b", { kind: "found", matchedTitle: null, retraction: null }],
    ["c", { kind: "weak", matchedTitle: null }], ["d", { kind: "notFound" }], ["e", { kind: "notIndexed" }], ["f", { kind: "web" }], ["g", { kind: "unchecked" }],
  ]);

  it("counts with Lekta's buckets", () => {
    expect(stateCounts(states)).toEqual({ total: 7, found: 2, missing: 1, retracted: 1, weak: 1, notIndexed: 1, unchecked: 2 });
    expect(t.summary(stateCounts(states))).toBe("Izvora 7: pronađeno 2, od toga povučeno 1, slično 1, nije pronađeno 1, domaćih 1, nije provjereno 2.");
    expect(t.summary(stateCounts(new Map()))).toBe("Izvora 0: pronađeno 0.");
  });

  it("names every state and never calls a source false", () => {
    const words = [...states.values()].map(t.state).concat(t.note, t.retraction("retracted", "10.1/x"), t.retraction("partial", ""), t.retraction("concern", ""));
    expect(new Set(words.slice(0, 7)).size).toBe(6);
    for (const w of words) expect(w).not.toMatch(/lažn|nepostoje/i);
  });
});

it("shares an unavailable answer within one pass and retries behind unseen queries in rotation", async () => {
  const sources = Array.from({ length: 2 * MAX_QUERIES + 1 }, (_, i) => book("s" + i, "K" + i));
  sources.splice(1, 0, book("copy", "K0"));
  const seen: string[] = [];
  const memo = new Map<string, ExistenceRead>();
  for (let pass = 0; pass < 3; pass++) {
    const result = await checkLiterature(sources, fake({}, seen), { memo });
    expect(result.kind).toBe("done");
    if (result.kind !== "done") throw new Error(result.kind);
    expect(result.states.get("s0")).toEqual({ kind: "unchecked" });
    expect(result.states.get("copy")).toEqual({ kind: "unchecked" });
    expect(seen).toHaveLength(MAX_QUERIES * (pass + 1));
  }
  expect(seen).toEqual(Array.from({ length: 3 * MAX_QUERIES }, (_, i) => "K" + (i % (2 * MAX_QUERIES + 1))));
});
