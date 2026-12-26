// @vitest-environment jsdom
import { act, createElement as h, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SummaryOutcome } from "@/client/process-summary";
import { usePasteThreshold } from "./usePasteThreshold";

const summaryRead = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("@/client/process-summary", () => ({ fetchProcessSummary: summaryRead.fetch }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let host: HTMLElement;
beforeEach(() => { summaryRead.fetch.mockReset(); host = document.body.appendChild(document.createElement("div")); root = createRoot(host); });
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

const ok = (above: number): SummaryOutcome => ({ kind: "ok", summary: { pastes: { listedAboveCharacters: above } } } as SummaryOutcome);
const current = () => true;
function Probe({ id, ready, live }: { id: string; ready: boolean; live: () => boolean }) {
  const threshold = usePasteThreshold(id, ready, live);
  return h("output", null, threshold === null ? "none" : String(threshold));
}
const render = (id = "work-a", ready = true, live = current) => act(() => root!.render(h(Probe, { id, ready, live })));
const settle = async () => act(async () => { await Promise.resolve(); });

describe("shared paste threshold", () => {
  it("does not duplicate the access read when StrictMode restarts effects", async () => {
    summaryRead.fetch.mockResolvedValue(ok(200));
    act(() => root!.render(h(StrictMode, null, h(Probe, { id: "work-a", ready: true, live: current }))));
    await settle();
    expect(host.textContent).toBe("200");
    expect(summaryRead.fetch).toHaveBeenCalledTimes(1);
  });

  it("reads only after verification, once per work even when playback rerenders or replay is retried", async () => {
    summaryRead.fetch.mockResolvedValue(ok(200));
    render("work-a", false);
    expect(summaryRead.fetch).not.toHaveBeenCalled();
    render(); await settle();
    expect(host.textContent).toBe("200");
    render(); render("work-a", false); render(); await settle();
    expect(summaryRead.fetch).toHaveBeenCalledTimes(1);
    expect(summaryRead.fetch).toHaveBeenCalledWith("work-a", current);
  });

  it("drops a late previous-work response while the next replay is loading", async () => {
    let finish!: (value: SummaryOutcome) => void;
    summaryRead.fetch.mockImplementationOnce(() => new Promise<SummaryOutcome>((resolve) => { finish = resolve; })).mockResolvedValue(ok(300));
    render();
    expect(host.textContent).toBe("none");
    render("work-b", false);
    await act(async () => { finish(ok(150)); });
    expect(host.textContent).toBe("none");
    render("work-b"); await settle();
    expect(host.textContent).toBe("300");
    expect(summaryRead.fetch).toHaveBeenCalledTimes(2);
  });

  it("does not show a late threshold after the session ends", async () => {
    let live = true;
    let finish!: (value: SummaryOutcome) => void;
    summaryRead.fetch.mockImplementation(() => new Promise<SummaryOutcome>((resolve) => { finish = resolve; }));
    render("work-a", true, () => live);
    live = false;
    await act(async () => { finish(ok(150)); });
    expect(host.textContent).toBe("none");
  });

  it("takes the threshold away while the record cannot be read again (R-203)", async () => {
    summaryRead.fetch.mockResolvedValue(ok(250));
    render(); await settle();
    expect(host.textContent).toBe("250");
    render("work-a", false);
    expect(host.textContent).toBe("none");
  });

  it("keeps the replay usable when the summary fails and permits a retry", async () => {
    summaryRead.fetch.mockResolvedValueOnce({ kind: "unavailable" }).mockResolvedValue(ok(250));
    render(); await settle();
    expect(host.textContent).toBe("none");
    render("work-a", false); render(); await settle();
    expect(host.textContent).toBe("250");
    expect(summaryRead.fetch).toHaveBeenCalledTimes(2);
  });
});
