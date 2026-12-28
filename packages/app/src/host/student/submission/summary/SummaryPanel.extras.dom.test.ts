// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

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
  it.each([false, true])("distinguishes browser reports and observed gaps (mixed %s)", async (mixed) => {
    const nextStartedAt = "2026-10-20T08:41:00.000Z";
    const gap = { previousEndedAt: "2026-10-20T12:05:00.000Z", nextStartedAt };
    const summary: ProcessSummaryV1 = {
      ...SUMMARY, recordState: "has_gaps", gaps: { evidenceKind: "observed", items: mixed ? [gap] : [] },
      sessions: { ...SUMMARY.sessions, count: 1, items: [{ from: nextStartedAt, to: nextStartedAt }] },
      stepsNotReceived: { evidenceKind: "declared", items: [gap] },
    };
    vi.stubGlobal("fetch", vi.fn(async () => json({})));
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(SummaryPanel, { ...base, summary: { kind: "ready", summary } })); });
    expect(host.textContent).toContain("Zapis ima praznine");
    expect(host.textContent).not.toContain("Zapis nema praznina");
    expect(host.textContent).toContain("izvedeno");
    expect(host.textContent).toContain("prije 20. 10. 2026. u 10:41");
    expect(host.textContent).toContain("Vrsta dokaza: izjavljeno.");
    expect(host.textContent?.includes("Vrsta dokaza: opaženo.")).toBe(mixed);
    expect(host.textContent).not.toContain("14:05 do");
    if (!mixed) expect(host.querySelector('[data-kind="gap"]')).toBeNull();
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
      await render({ kind: "error" });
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
