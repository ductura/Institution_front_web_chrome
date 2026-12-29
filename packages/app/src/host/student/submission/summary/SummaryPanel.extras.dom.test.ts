// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { summaryMeasures as measure } from "../../../shared/work-review/summary-measures.hr";
import type { ProcessSummaryV1 } from "../../../../../../../src/client/process-summary.ts";
import SummaryPanel, { type SummaryPanelProps } from "./SummaryPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SUMMARY: ProcessSummaryV1 = {
  summaryFormat: "ductus-process-summary-v1",
  sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 0, items: [] },
  pastes: { evidenceKind: "observed", listedAboveCharacters: 200, smallerCount: 0, listed: [] },
  gaps: { evidenceKind: "observed", items: [] }, recordState: "complete",
};
const base: SummaryPanelProps = {
  summary: { kind: "ready", summary: SUMMARY }, notes: { kind: "ready", notes: [] }, submitted: false, confirmed: true, online: true,
  workHref: "/student/radni-prostor/a-1", onRetry: () => undefined, onAddNote: async () => ({ kind: "unavailable" }) as never, onNoteAdded: () => undefined,
  assignmentId: "izmisljen-zadatak-1", disputes: { port: { list: async () => ({ kind: "ready", disputes: [] }), add: async () => ({ kind: "unavailable" }) } as never, documentId: "izmisljeni-rad-1" },
};
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

describe("process summary extras in the panel (F4-PRE-R04)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

  const minute = "2026-10-12T08:02:00.000Z";
  const stateTag = (host: HTMLElement) =>
    [...host.querySelectorAll("h3")].find((heading) => heading.textContent === "Stanje zapisa")?.nextElementSibling?.textContent;

  it("R-27: derives a complete state from the absence of both kinds of gaps", async () => {
    const host = document.createElement("div");
    root = createRoot(host);
    await act(async () => root?.render(h(SummaryPanel, { ...base, assignmentId: undefined, disputes: undefined })));
    expect(stateTag(host)).toBe("izvedeno");
    expect(host.textContent).toContain("Zapis je cjelovit.");
  });

  it.each([{ previousEndedAt: minute, nextStartedAt: minute }, { nextStartedAt: minute }])(
    "marks the same declared gap on the track and in the list for %o", async (step) => {
      const summary = {
        ...SUMMARY, recordState: "has_gaps" as const,
        sessions: { ...SUMMARY.sessions, count: 1, items: [{ from: minute, to: "2026-10-12T08:04:00.000Z" }] },
        stepsNotReceived: { evidenceKind: "declared" as const, items: [step] },
      };
      const host = document.createElement("div");
      root = createRoot(host);
      await act(async () => root?.render(h(SummaryPanel, { ...base, assignmentId: undefined, disputes: undefined, summary: { kind: "ready", summary } })));
      const row = [...host.querySelectorAll("li")].find((li) => li.textContent?.includes("Vrsta dokaza: izjavljeno."));
      expect(row?.textContent?.match(/10:02/g)).toHaveLength(1);
      expect(stateTag(host)).toBe("izvedeno");
      expect(host.querySelectorAll('figure div[aria-hidden="true"] > span[data-kind="declared"]')).toHaveLength(1);
      expect(host.querySelector('figure li[data-kind="declared"]')?.textContent).toContain("izjavljeno");
      expect(host.querySelector('figure li[data-kind="gap"]')).toBeNull();
    },
  );

  it("distinguishes observed and declared gaps at a shared minute", async () => {
    const pair = { previousEndedAt: minute, nextStartedAt: "2026-10-12T08:03:00.000Z" };
    const summary = {
      ...SUMMARY, recordState: "has_gaps" as const,
      sessions: { ...SUMMARY.sessions, count: 1, items: [{ from: minute, to: "2026-10-12T08:04:00.000Z" }] },
      gaps: { ...SUMMARY.gaps, items: [pair] },
      stepsNotReceived: { evidenceKind: "declared" as const, items: [pair] },
    };
    const host = document.createElement("div");
    root = createRoot(host);
    await act(async () => root?.render(h(SummaryPanel, { ...base, assignmentId: undefined, disputes: undefined, summary: { kind: "ready", summary } })));
    const kinds = [...host.querySelectorAll("figure span[data-kind]")].map((mark) => mark.getAttribute("data-kind"));
    expect(kinds).toEqual(["gap", "declared"]);
    expect(host.textContent).toContain("izvan zabilježenih praznina");
    for (const note of [measure.period, measure.sessions, measure.gaps, measure.pastes]) {
      const shown = [...host.querySelectorAll("p, dd")].find((item) => item.textContent === note);
      expect(shown).toBeDefined();
      expect(shown!.closest("details")).toBeNull();
    }
    expect(host.textContent).not.toContain(measure.versions);
    expect(host.textContent).not.toContain(measure.requests);
    expect(stateTag(host)).toBe("izvedeno");
    expect(host.textContent).toContain("Vrsta dokaza: opaženo.");
    expect(host.textContent).toContain("Vrsta dokaza: izjavljeno.");
  });

  it.each([2, 3, null])("offers provenance topics only for the confirmed revision, got %s", async (revision) => {
    const kinds = ["typed", "assistant_inserted", "assistant_match", "imported_file", "pasted_known", "pasted_unknown", "unknown_input"];
    const parts = kinds.map((kind) => ({ kind, percent: 0, characters: 0, changes: 0 }));
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) => {
      if (String(url).endsWith("/origin-composition/v2")) return json({ parts, basis: { characters: 0, changes: 0 } });
      if (String(url).includes("/origin-segments")) return json({ revision, segments: [], lektaEdits: [] });
      return json({});
    }));
    const host = document.createElement("div");
    root = createRoot(host);
    const confirmedWork = { documentId: "izmisljeni-rad-1", revision: 2 };
    await act(async () => root?.render(h(SummaryPanel, { ...base, confirmedWork })));
    expect(host.querySelectorAll('[data-fact$="/marks"],[data-fact$="/shares"]')).toHaveLength(revision === 2 ? 2 : 0);
    expect(host.querySelectorAll('[data-fact$="/assistant"],[data-fact$="/declaration"],[data-fact$="/versions"]')).toHaveLength(0);
  });

  it("explains a partial list of version records without claiming it counts only submissions", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) => String(url).endsWith("/versions")
      ? json({ versions: [
        { kind: "submission", revision: 3, savedMinute: minute, afterDeadline: false },
        { kind: "checkpoint", revision: 3, savedMinute: minute },
      ], nextBeforeRevision: 3 }) : json({})));
    const host = document.createElement("div");
    root = createRoot(host);
    await act(async () => root?.render(h(SummaryPanel, base)));
    const row = [...host.querySelectorAll("dt")].find((item) => item.textContent === "Verzije")!.parentElement!;
    expect(row.querySelector("dd")?.textContent).toBe("2+");
    expect(row.textContent).toContain(measure.versions);
    expect(row.textContent).toContain(measure.partial);
    expect(host.textContent).not.toContain(measure.submissions);
  });

  it("explains why the share and the number of marked ranges measure different things", async () => {
    const kinds = ["typed", "assistant_inserted", "assistant_match", "imported_file", "pasted_known", "pasted_unknown", "unknown_input"];
    const parts = kinds.map((kind) => ({ kind, percent: 0, characters: 0, changes: 0 }));
    const range = { blockId: "00000000-0000-4000-8000-0000000000b1", segmentRef: null };
    const segments = [
      { ...range, start: 0, end: 287, kind: "pasted_unknown" },
      { ...range, start: 287, end: 292, kind: "typed" },
      { ...range, start: 292, end: 298, kind: "pasted_unknown" },
    ];
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) => {
      if (String(url).endsWith("/origin-composition/v2")) return json({ parts, basis: { characters: 0, changes: 0 } });
      if (String(url).includes("/origin-segments")) return json({ revision: 2, segments, lektaEdits: [] });
      return json({});
    }));
    const host = document.createElement("div");
    root = createRoot(host);
    await act(async () => root?.render(h(SummaryPanel, base)));
    const lines = [...host.querySelectorAll("li")].map((item) => item.textContent);
    expect(lines).toContain("Zalijepljeno, izvor nepoznat: 0 %");
    expect(lines).toContain("Zalijepljeno, izvor nepoznat: 2");
    expect(host.textContent).toContain("prema broju znakova u svim zabilježenim promjenama rada");
    expect(host.textContent).toContain("Broj oznaka pokazuje koliko je dijelova teksta označeno");
  });

  it("mounts the extra reads only for a ready summary, including after a retry", async () => {
    const fetch = vi.fn(async () => json({}));
    vi.stubGlobal("fetch", fetch);
    const errors = vi.spyOn(console, "error");
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const render = (summary: SummaryPanelProps["summary"]) =>
      act(async () => { root?.render(h(SummaryPanel, { ...base, summary })); });
    try {
      await render({ kind: "loading" });
      expect(fetch).not.toHaveBeenCalled();
      await render(base.summary);
      const first = fetch.mock.calls.length;
      expect(first).toBeGreaterThan(0);
      expect(host.textContent).toContain(measure.sessions);
      await render({ kind: "error" });
      expect(host.textContent).not.toContain(measure.sessions);
      await render({ kind: "loading" });
      expect(fetch).toHaveBeenCalledTimes(first);
      await render(base.summary);
      expect(fetch).toHaveBeenCalledTimes(2 * first);
      expect(errors).not.toHaveBeenCalled();
    } finally {
      errors.mockRestore();
    }
  });

  it("reads the declaration again, and only it, when the declaration key changes", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) => { urls.push(String(url)); return json({}); }));
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(SummaryPanel, { ...base, declarationKey: 1 })); });
    const declaration = () => urls.filter((u) => u.endsWith("/declaration-v3")).length;
    const before = urls.length;
    expect(declaration()).toBe(1);
    await act(async () => { root?.render(h(SummaryPanel, { ...base, declarationKey: 1 })); });
    expect(declaration()).toBe(1);
    await act(async () => { root?.render(h(SummaryPanel, { ...base, declarationKey: 2 })); });
    expect(declaration()).toBe(2);
    expect(urls.length - before).toBe(1);
  });
});
