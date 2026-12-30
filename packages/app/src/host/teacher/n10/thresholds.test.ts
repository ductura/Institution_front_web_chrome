// @vitest-environment jsdom
// P-1 rule 12 in the N-10 summary (PIL-P1-PRAGOVI-PRIKAZ): the three labels per kind, the notice, and nothing
// at all without faculty thresholds. Invented work and rules only; no real person or text.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FAKE_DETAILS, FAKE_EMPTY, FAKE_SUMMARY, FAKE_THRESHOLDS, FAKE_VERSIONS, fakeN10Port } from "./fake-port";
import { n10Messages as text } from "./messages.hr";
import { loadSummary, measuredLine, noComparisonLine, rulesLine, thresholdRows, type N10Port, type ThresholdsOutcome } from "./model";
import { atEdge } from "./model";
import { ORIGIN_KINDS } from "../../shared/provenance/origin";
import { readOriginThresholds } from "./port";
import SummaryPage from "./SummaryPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ORIGIN = "https://ductura.example.invalid";
const DOCUMENT = "izmisljeni-rad-1";
const DETAILS = { kind: "ok", summary: FAKE_SUMMARY, details: FAKE_DETAILS } as const;
const VERSIONS = { kind: "ready", versions: FAKE_VERSIONS } as const;
const withRules = (rules: ThresholdsOutcome) => fakeN10Port(FAKE_SUMMARY, DETAILS, VERSIONS, rules);

function reader(response: Response | Error, current = true) {
  const transport = vi.fn<typeof fetch>();
  if (response instanceof Error) transport.mockRejectedValue(response);
  else transport.mockResolvedValue(response);
  return { transport, read: () => readOriginThresholds(DOCUMENT, () => current, { baseUrl: ORIGIN, fetchImpl: transport }) };
}

let root: Root | null = null;
async function show(port: N10Port) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(h(SummaryPage, { port, documentId: "d1", workHref: "/aplikacija/nastavnik/rad/d1", signInHref: "/x", map: h("div") }));
  });
  return host;
}
const rulesSection = (host: HTMLElement) =>
  [...host.querySelectorAll("section")].find((s) => s.querySelector("h2")?.textContent === text.rulesTitle) ?? null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

describe("faculty rules: model", () => {
  it("orders the kinds by the closed list, never by state", () => {
    const rows = thresholdRows([
      { origin: "pasted_unknown", state: "exceeded" },
      { origin: "assistant_match", state: "in_line" },
      { origin: "assistant_inserted", state: "for_review" },
    ]);
    expect(rows?.map((r) => r.origin)).toEqual(["assistant_inserted", "assistant_match", "pasted_unknown"]);
  });

  it("refuses an answer that names a kind twice", () => {
    expect(thresholdRows([{ origin: "assistant_match", state: "in_line" }, { origin: "assistant_match", state: "exceeded" }])).toBeNull();
  });

  it("adds the rules to the summary only when the faculty has thresholds", async () => {
    expect(await loadSummary(withRules({ kind: "ok", rows: FAKE_THRESHOLDS }), "d1"))
      .toEqual({ kind: "ready", summary: FAKE_SUMMARY, details: FAKE_DETAILS, versions: FAKE_VERSIONS, thresholds: { rows: FAKE_THRESHOLDS } });
    for (const rules of [{ kind: "ok", rows: [] }, { kind: "unavailable" }, { kind: "notFound" }, { kind: "signedOut" }] as const) {
      expect(await loadSummary(withRules(rules), "d1")).not.toHaveProperty("thresholds");
    }
    const { thresholds: _, ...withoutRules } = withRules({ kind: "ok", rows: FAKE_THRESHOLDS });
    expect(await loadSummary(withoutRules, "d1")).not.toHaveProperty("thresholds");
    const boom: N10Port = { ...withRules({ kind: "ok", rows: [] }), thresholds: async () => { throw new Error("x"); } };
    expect((await loadSummary(boom, "d1")).kind).toBe("ready");
  });
});

describe("R-155: the rules a submitted work was submitted under", () => {
  const rows = FAKE_THRESHOLDS;
  const kept = { basis: "submission", changedSince: false } as const;
  const changed = { basis: "submission", changedSince: true } as const;
  const unknown = { basis: "unknown" } as const;

  it("says which rules the comparison follows, and nothing for a server that does not say", () => {
    expect(rulesLine({ rows })).toBeNull();
    expect(rulesLine({ rows, rules: { basis: "current" } })).toBe(text.rulesCurrent);
    expect(rulesLine({ rows, rules: kept })).toBe(text.rulesAtSubmission);
    expect(rulesLine({ rows, rules: changed })).toBe(`${text.rulesAtSubmission} ${text.rulesChangedSince}`);
    expect(rulesLine({ rows: [], rules: kept })).toBe(text.rulesNoneAtSubmission);
    expect(rulesLine({ rows: [], rules: unknown })).toBe(text.rulesUnknown);
  });

  it("never says that no rules are set when those of the submission are not known", () => {
    expect(noComparisonLine({ rows: [] }, "nema")).toBe("nema");
    expect(noComparisonLine({ rows: [], rules: { basis: "current" } }, "nema")).toBe("nema");
    expect(noComparisonLine({ rows: [], rules: unknown }, "nema")).toBe(text.rulesUnknown);
    expect(noComparisonLine({ rows: [], rules: { basis: "current" }, emptyComparison: false }, "nema")).toBe(text.rulesCurrent);
    expect(noComparisonLine({ rows: [], rules: changed }, "nema")).toBe(`${text.rulesNoneAtSubmission} ${text.rulesChangedSince}`);
  });

  it("reads the rules with the comparison and refuses a comparison under unknown rules", async () => {
    const row = { origin: "pasted_unknown", state: "exceeded", measuredPercent: 12, thresholdPercent: 10 };
    expect(await reader(Response.json({ comparison: [row], rules: changed })).read()).toEqual({ kind: "ok", rows: [row], rules: changed });
    expect(await reader(Response.json({ comparison: [], rules: unknown })).read()).toEqual({ kind: "ok", rows: [], rules: unknown });
    for (const body of [
      { comparison: [row], rules: unknown }, { comparison: [row], rules: { basis: "submission" } },
      { comparison: [row], rules: { basis: "guessed" } }, { comparison: [row], rules: { ...changed, submittedAt: "2026-12-20T10:00:00.000Z" } },
    ]) expect(await reader(Response.json(body)).read()).toEqual({ kind: "unavailable" });
  });

  it("shows the sentence in the summary, also when the rules are not known", async () => {
    const shown = rulesSection(await show(withRules({ kind: "ok", rows, rules: changed })));
    expect(shown?.querySelector("[data-rules-basis]")?.textContent).toBe(`${text.rulesAtSubmission} ${text.rulesChangedSince}`);
    act(() => root?.unmount());
    const none = rulesSection(await show(withRules({ kind: "ok", rows: [], rules: unknown })));
    expect(none?.textContent).toContain(text.rulesUnknown);
    expect(none?.textContent).not.toContain(text.rulesNotice);
    expect(none?.querySelector("li")).toBeNull();
  });
});

describe("faculty rules: read", () => {
  it("asks work.origin-thresholds-second.get for the work", async () => {
    const { transport, read } = reader(Response.json({ comparison: [{ origin: "pasted_unknown", state: "exceeded", measuredPercent: 12, thresholdPercent: 10 }] }));
    expect(await read()).toEqual({ kind: "ok", rows: [{ origin: "pasted_unknown", state: "exceeded", measuredPercent: 12, thresholdPercent: 10 }] });
    const [url, init] = transport.mock.calls[0] ?? [];
    expect(String(url)).toBe(`${ORIGIN}/api/v1/works/${DOCUMENT}/origin-thresholds/v2`);
    expect(init?.method).toBe("GET");
  });

  it.each([["D-345", "typed"], ["D-343", "unknown_input"]])("%s: a comparison an older server still sends for %s is left out, the rest is shown", async (_decision, origin) => {
    const old = { origin, state: "exceeded", measuredPercent: 9, thresholdPercent: 5 };
    const pasted = { origin: "pasted_unknown", state: "in_line", measuredPercent: 3, thresholdPercent: 5 };
    expect(await reader(Response.json({ comparison: [old, pasted] })).read()).toEqual({ kind: "ok", rows: [pasted] });
    expect(await reader(Response.json({ comparison: [old] })).read()).toEqual({ kind: "ok", rows: [] });
    // Left out only once the whole answer is checked.
    for (const comparison of [[old, old], [{ ...old, state: "in_line" }]])
      expect(await reader(Response.json({ comparison })).read()).toEqual({ kind: "unavailable" });
  });

  it("shows the five kinds of an older server that compares all seven", async () => {
    const row = (origin: string) => ({ origin, state: "exceeded", measuredPercent: 9, thresholdPercent: 5 });
    const read = await reader(Response.json({ comparison: ORIGIN_KINDS.map(row) })).read();
    expect(read).toEqual({ kind: "ok", rows: ["assistant_inserted", "assistant_match", "imported_file", "pasted_known", "pasted_unknown"].map(row) });
    expect(await reader(Response.json({ comparison: ["typed", "unknown_input"].map(row) })).read()).toEqual({ kind: "ok", rows: [] });
  });

  it("gives no rows when the faculty has no thresholds", async () => {
    expect(await reader(Response.json({ comparison: [] })).read()).toEqual({ kind: "ok", rows: [] });
  });

  it("keeps X and Y beside every label (NF-NAS-6B)", async () => {
    const comparison = [
      { origin: "pasted_unknown", state: "exceeded", measuredPercent: 12.5, thresholdPercent: 10 },
      { origin: "assistant_match", state: "in_line", measuredPercent: 10, thresholdPercent: 10 },
      { origin: "pasted_known", state: "for_review", measuredPercent: 0.1, thresholdPercent: 0 },
      { origin: "imported_file", state: "for_review", measuredPercent: 3, thresholdPercent: 2 },
    ];
    expect(await reader(Response.json({ comparison })).read()).toEqual({
      kind: "ok",
      rows: [
        { origin: "assistant_match", state: "in_line", measuredPercent: 10, thresholdPercent: 10 },
        { origin: "imported_file", state: "for_review", measuredPercent: 3, thresholdPercent: 2 },
        { origin: "pasted_known", state: "for_review", measuredPercent: 0.1, thresholdPercent: 0 },
        { origin: "pasted_unknown", state: "exceeded", measuredPercent: 12.5, thresholdPercent: 10 },
      ],
    });
  });

  it("says „izmjereno X % prema pravilu Y %” only for a row with both numbers", () => {
    expect(measuredLine({ origin: "pasted_unknown", state: "exceeded", measuredPercent: 12.5, thresholdPercent: 10 }))
      .toBe("izmjereno 12,5 % prema pravilu 10 %, nije dokaz autorstva");
    expect(measuredLine({ origin: "assistant_match", state: "in_line", measuredPercent: 0, thresholdPercent: 0 })).toBe("izmjereno 0 % prema pravilu 0 %, nije dokaz autorstva. Granično područje. Uspoređeni udio jednak je pragu.");
    expect(measuredLine({ origin: "assistant_match", state: "in_line" })).toBeNull();
  });

  it("refuses an answer with a share outside the contract, a label X and Y contradict, or an unknown state", async () => {
    for (const extra of [
      { origin: "assistant_match", state: "in_line", measuredPercent: 1, thresholdPercent: 120 },
      { origin: "assistant_match", state: "in_line", measuredPercent: -1, thresholdPercent: 10 },
      { origin: "assistant_match", state: "in_line", measuredPercent: "12", thresholdPercent: 20 },
      { origin: "assistant_match", state: "in_line", measuredPercent: 1, thresholdPercent: 10, percent: 12 },
      { origin: "assistant_match", state: "suspicious", measuredPercent: 12, thresholdPercent: 10 },
      { origin: "assistant_match", state: "in_line" },
      { origin: "assistant_match", state: "for_review", measuredPercent: 3 },
      { origin: "assistant_match", state: "in_line", thresholdPercent: 120 },
      { origin: "assistant_match", state: "in_line", measuredPercent: -1 },
      { origin: "assistant_match", state: "in_line", measuredPercent: "12" },
      { origin: "assistant_match", state: "in_line", percent: 12 },
      { origin: "assistant_match", state: "in_line", measuredPercent: 12, thresholdPercent: 10 },
      { origin: "assistant_match", state: "exceeded", measuredPercent: 10, thresholdPercent: 10 },
      { origin: "assistant_match", state: "for_review", measuredPercent: 3, thresholdPercent: 10 },
      { origin: "assistant_match", state: "suspicious" },
    ]) expect(await reader(Response.json({ comparison: [extra] })).read()).toEqual({ kind: "unavailable" });
    expect(await reader(Response.json({ comparison: [], rank: 1 })).read()).toEqual({ kind: "unavailable" });
  });

  it("maps 401, 404, 503 and a network failure, and sends nothing after sign-out", async () => {
    const json = (status: number, code: string) => Response.json({ code }, { status });
    expect(await reader(json(401, "unauthorized")).read()).toEqual({ kind: "signedOut" });
    expect(await reader(json(404, "not_found")).read()).toEqual({ kind: "notFound" });
    expect(await reader(json(503, "unavailable")).read()).toEqual({ kind: "unavailable" });
    expect(await reader(new Error("offline")).read()).toEqual({ kind: "unavailable" });
    const signedOut = reader(Response.json({ comparison: [] }), false);
    expect(await signedOut.read()).toEqual({ kind: "signedOut" });
    expect(signedOut.transport).not.toHaveBeenCalled();
  });
});

describe("faculty rules: view", () => {
  it("shows each kind with its label for all three states and the notice", async () => {
    const section = rulesSection(await show(withRules({ kind: "ok", rows: FAKE_THRESHOLDS })));
    expect(section).not.toBeNull();
    expect(section!.textContent).toContain(text.rulesNotice);
    const items = [...section!.querySelectorAll("[data-origin]")].map((li) => [li.getAttribute("data-origin"), li.textContent]);
    expect(items).toEqual([
      ["assistant_inserted", "Umetnuto iz pomoćnikau skladu"],
      ["pasted_known", "Zalijepljeno, podrijetlo poznatoza pregled"],
      ["pasted_unknown", "Zalijepljeno, podrijetlo nepoznatoprekoračeno"],
    ]);
    expect(section!.textContent).not.toMatch(/\d|%/);
  });

  it("NF-NAS-6B: shows X and Y on the card of a kind the server measured, and the label alone on the others", async () => {
    const rows = [
      { origin: "assistant_inserted", state: "in_line", measuredPercent: 2, thresholdPercent: 5 },
      { origin: "pasted_unknown", state: "exceeded" },
    ] as const;
    const section = rulesSection(await show(withRules({ kind: "ok", rows })));
    const items = [...section!.querySelectorAll("[data-origin]")].map((li) => li.textContent);
    expect(items[0]).toContain("izmjereno 2 % prema pravilu 5 %, nije dokaz autorstva");
    expect(items[0]).toContain("u skladu");
    expect(items[1]).not.toMatch(/\d|%/);
  });

  it.each([["D-345", "typed"], ["D-343", "unknown_input"]])("%s: shows no faculty rules when the only one is an old rule for %s", async (_decision, origin) => {
    const old = { origin, state: "for_review", measuredPercent: 9, thresholdPercent: 5 };
    const rules = await reader(Response.json({ comparison: [old] })).read();
    const host = await show(withRules(rules));
    expect(host.textContent).toContain(text.stateTitle);
    expect(rulesSection(host)).toBeNull();
  });

  it("shows nothing about faculty rules without thresholds or when they cannot be read", async () => {
    for (const rules of [{ kind: "ok", rows: [] }, { kind: "unavailable" }] as const) {
      const host = await show(withRules(rules));
      expect(host.textContent).toContain(text.stateTitle);
      expect(rulesSection(host)).toBeNull();
      expect(host.textContent).not.toContain(text.rulesNotice);
      act(() => root?.unmount());
      root = null;
      document.body.innerHTML = "";
    }
  });
});

it.each([
  [0.04, 0, "exceeded", "Uspoređeni udio veći je od praga."],
  [20.04, 20, "for_review", "Uspoređeni udio veći je od praga."],
  [19.96, 20, "in_line", "Uspoređeni udio manji je od praga."],
  [20, 20, "in_line", "Uspoređeni udio jednak je pragu."],
  [100, 100, "in_line", "Uspoređeni udio jednak je pragu."],
] as const)("R-113: explains the compared values %s and %s even with identical displayed percentages", async (x, y, state, explanation) => {
  const row = { origin: "pasted_unknown", state, measuredPercent: x, thresholdPercent: y } as const;
  const section = rulesSection(await show(withRules({ kind: "ok", rows: [row] })))!;
  const line = section.querySelector("[data-origin]")!.textContent!;
  expect(line).toContain(explanation);
  expect(line).toContain("nije dokaz autorstva");
  expect(line).toContain(state === "for_review" ? text.rulesForReview : state === "exceeded" ? text.rulesExceeded : text.rulesInLine);
  expect(line.includes("zaokruženo za prikaz")).toBe(x !== y);
  expect(line).not.toMatch(/0,04|19,96|20,04/);
});

it("R-113: figures that read the same as shown are called the edge", () => {
  const row = { origin: "pasted_unknown" as const, state: "exceeded" as const, measuredPercent: 20.04, thresholdPercent: 20 };
  expect(atEdge(row)).toBe(true);
  expect(atEdge({ ...row, measuredPercent: 20.4 })).toBe(false);
  expect(atEdge({ origin: "pasted_unknown", state: "exceeded" })).toBe(false);
});

describe.each([["recorded", FAKE_SUMMARY], ["empty", FAKE_EMPTY]] as const)("R-155: basis on a %s record", (_, summary) => {
  it.each([
    [{ basis: "unknown" }, text.rulesUnknown],
    [{ basis: "submission", changedSince: false }, text.rulesNoneAtSubmission],
    [{ basis: "submission", changedSince: true }, `${text.rulesNoneAtSubmission} ${text.rulesChangedSince}`],
    [{ basis: "current" }, "Trenutačno nema pragova za podrijetlo teksta."],
  ] as const)("retains the original empty comparison for %j", async (rules, phrase) => {
    const answer = await reader(Response.json({ comparison: [], rules })).read();
    const host = await show(fakeN10Port(summary, DETAILS, VERSIONS, answer));
    const basis = host.querySelector("[data-rules-basis]");
    expect(basis?.textContent).toBe(phrase);
    expect(host.textContent).not.toContain(text.rulesNotice);
    expect(host.querySelector("[data-origin]")).toBeNull();
    if (summary === FAKE_EMPTY) expect(host.textContent).toContain(text.emptyReason);
  });

  it.each(["typed", "unknown_input"])("does not mistake an omitted %s row for an empty comparison", async (origin) => {
    const comparison = [{ origin, state: "in_line", measuredPercent: 2, thresholdPercent: 5 }];
    const rules = { basis: "submission", changedSince: true };
    const answer = await reader(Response.json({ comparison, rules })).read();
    const host = await show(fakeN10Port(summary, DETAILS, VERSIONS, answer));
    expect(host.querySelector("[data-rules-basis]")?.textContent).toBe(`${text.rulesAtSubmission} ${text.rulesChangedSince}`);
    expect(host.textContent).not.toContain(text.rulesNoneAtSubmission);
    expect(host.querySelector("[data-origin]")).toBeNull();
  });

  it("adds no basis to a legacy response", async () => {
    const answer = await reader(Response.json({ comparison: [] })).read();
    const host = await show(fakeN10Port(summary, DETAILS, VERSIONS, answer));
    expect(host.querySelector("[data-rules-basis]")).toBeNull();
  });
});
