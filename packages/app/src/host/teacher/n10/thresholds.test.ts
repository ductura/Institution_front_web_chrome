// @vitest-environment jsdom
// P-1 rule 12 in the N-10 summary (PIL-P1-PRAGOVI-PRIKAZ): the three labels per kind, the notice, and nothing
// at all without faculty thresholds. Invented work and rules only; no real person or text.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FAKE_DETAILS, FAKE_SUMMARY, FAKE_THRESHOLDS, FAKE_VERSIONS, fakeN10Port } from "./fake-port";
import { n10Messages as text } from "./messages.hr";
import { loadSummary, measuredLine, thresholdRows, type N10Port, type ThresholdsOutcome } from "./model";
import { ORIGIN_KINDS } from "../../shared/provenance/origin";
import { readOriginThresholds } from "./port";
import SummaryPage from "./SummaryPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ORIGIN = "https://ductura.example.invalid";
const DOCUMENT = "izmisljeni-rad-1";
const DETAILS = { kind: "ok", details: FAKE_DETAILS } as const;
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
      .toEqual({ kind: "ready", summary: FAKE_SUMMARY, details: FAKE_DETAILS, versions: FAKE_VERSIONS, thresholds: FAKE_THRESHOLDS });
    for (const rules of [{ kind: "ok", rows: [] }, { kind: "unavailable" }, { kind: "notFound" }, { kind: "signedOut" }] as const) {
      expect(await loadSummary(withRules(rules), "d1")).not.toHaveProperty("thresholds");
    }
    const { thresholds: _, ...withoutRules } = withRules({ kind: "ok", rows: FAKE_THRESHOLDS });
    expect(await loadSummary(withoutRules, "d1")).not.toHaveProperty("thresholds");
    const boom: N10Port = { ...withRules({ kind: "ok", rows: [] }), thresholds: async () => { throw new Error("x"); } };
    expect((await loadSummary(boom, "d1")).kind).toBe("ready");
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
    expect(measuredLine({ origin: "assistant_match", state: "in_line", measuredPercent: 0, thresholdPercent: 0 })).toBe("izmjereno 0 % prema pravilu 0 %, nije dokaz autorstva");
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

describe("threshold basis from the response", () => {
  it.each([
    [{ basis: "unknown" }, "Pravila u trenutku predaje nisu poznata"],
    [{ basis: "submission", changedSince: true }, "U trenutku predaje fakultet nije imao"],
    [{ basis: "current" }, "Trenutačno nema pragova"],
  ] as const)("distinguishes an empty comparison for %j", async (rules, phrase) => {
    const answer = await reader(Response.json({ comparison: [], rules })).read();
    const section = rulesSection(await show(withRules(answer)));
    expect(section?.textContent).toContain(phrase);
    expect(section?.textContent).not.toContain(text.rulesNotice);
    expect(section?.querySelector("li")).toBeNull();
    if (rules.basis === "submission") expect(section?.textContent).toContain("poslije promijenio");
  });

  it("does not mistake filtered rows for no thresholds or allow rows with unknown rules", async () => {
    const comparison = [{ origin: "typed", state: "in_line", measuredPercent: 2, thresholdPercent: 5 }];
    expect(await reader(Response.json({ comparison, rules: { basis: "unknown" } })).read()).toEqual({ kind: "unavailable" });
    const answer = await reader(Response.json({ comparison, rules: { basis: "submission", changedSince: false } })).read();
    expect(answer.kind).toBe("ok");
    expect((await show(withRules(answer))).textContent).not.toContain("nije imao pravila");
  });

  it("retains the comparison and original basis after rules change", async () => {
    const comparison = [{ origin: "assistant_match", state: "in_line", measuredPercent: 2, thresholdPercent: 5 }];
    const answer = await reader(Response.json({ comparison, rules: { basis: "submission", changedSince: true } })).read();
    const section = rulesSection(await show(withRules(answer)));
    expect(section?.textContent).toContain("Vrijede pravila iz trenutka predaje.");
    expect(section?.textContent).toContain("poslije promijenio");
    expect(section?.textContent).toContain(text.rulesInLine);
  });
});
