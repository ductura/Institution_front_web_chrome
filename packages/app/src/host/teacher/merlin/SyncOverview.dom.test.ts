// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SyncOverview } from "./SyncOverview";
import { merlinSyncMessages as m } from "./sync.messages.hr";
import type { SyncRead } from "./sync";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("SyncOverview", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });
  async function mount(read: (id: string) => Promise<SyncRead>) {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(SyncOverview, { assignmentId: "a1", read })); });
    return host;
  }
  it("shows the cause of a failure", async () => {
    const host = await mount(async () => ({ kind: "ready", items: [{ packageId: "p1", requestedAt: "2026-11-24T10:00:00Z", state: "failed", errorCode: "too_large" }] }));
    expect(host.textContent).toContain(m.errors.too_large);
  });
  it("says a failed read is an error with retry, not an empty list", async () => {
    const read = vi.fn<(id: string) => Promise<SyncRead>>().mockResolvedValueOnce({ kind: "unavailable" }).mockResolvedValue({ kind: "ready", items: [] });
    const host = await mount(read);
    expect(host.textContent).toContain(m.unavailable);
    expect(host.textContent).not.toContain(m.empty);
    await act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === m.retry)!.click(); });
    expect(host.textContent).toContain(m.empty);
    expect(read).toHaveBeenCalledTimes(2);
  });
  it("treats another's or a missing assignment as not found", async () => {
    const host = await mount(async () => ({ kind: "not_found" }));
    expect(host.textContent).toContain(m.notFound);
  });
});
