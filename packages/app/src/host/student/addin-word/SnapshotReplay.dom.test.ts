// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { SnapshotReplay } from "./SnapshotReplay";
import { addinWordText as t } from "./messages.hr";
import type { AddinRecord } from "./read";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps a paused snapshot through polling, advances by identity and clears a removed frame", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  vi.useFakeTimers();
  const records = ["1", "2", "3", "4"].map((recordId): AddinRecord => ({
    recordId, linkId: "link", kind: "snapshot", trigger: "interval", characters: 1,
    source: "addin_word", receivedAt: "2026-12-13T10:0" + recordId + ":00.000Z",
  }));
  const read = vi.fn(async (_id: string, input: { params: { recordId: string } }) =>
    ({ok: true, body: { ...records[Number(input.params.recordId) - 1], text: "Tekst " + input.params.recordId }}));
  const call = () => read as never;
  const show = async (rows: AddinRecord[]) => act(async () => root.render(h(SnapshotReplay,
    {linkId: "link", assignmentId: "work", here: "/work", call, records: rows.reverse()})));
  const click = async (name: string) => act(async () => { [...host.querySelectorAll("button")].find(b => b.textContent === name)!.click(); });
  try {
    await show(records.slice(0, 3));
    await click(t.play);
    await click(t.pause);
    await show(records.slice());
    expect(host.textContent).toContain("Tekst 1");
    expect(read).toHaveBeenCalledTimes(1);
    await click(t.play);
    await act(async () => { await vi.advanceTimersByTimeAsync(2100); });
    expect(host.textContent).toContain("Tekst 2");
    await show(records.slice(1));
    expect(host.textContent).toContain("Tekst 2");
    expect(read).toHaveBeenCalledTimes(2);
    await show(records.slice(2));
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(host.textContent).not.toContain("Tekst");
    expect(read).toHaveBeenCalledTimes(2);
  } finally { act(() => root.unmount()); vi.useRealTimers(); }
});
