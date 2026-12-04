// @vitest-environment jsdom
// ED-CIJELI B103: the hook that reads, sets and clears chapter deadlines. Invented ids and days only.
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DuesApi } from "../draft-panel/chapter-dues";
import { useChapterDues } from "./use-chapter-dues";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const A = "11111111-1111-4111-8111-111111111111";
const roots: Root[] = [];
afterEach(() => { act(() => { roots.splice(0).forEach((r) => r.unmount()); }); document.body.replaceChildren(); });

type View = ReturnType<typeof useChapterDues>;
async function probe(documentId: string, api: DuesApi) {
  const out: { now: View | null } = { now: null };
  function Probe(): ReactNode { out.now = useChapterDues(documentId, api); return null; }
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  roots.push(root);
  await act(async () => { root.render(createElement(Probe)); });
  return out;
}

describe("useChapterDues", () => {
  it("reads the work's deadlines", async () => {
    const api: DuesApi = { read: vi.fn(async () => ({ kind: "ready", dues: { [A]: "2026-12-04" } }) as const), set: vi.fn() };
    const v = await probe("dok-1", api);
    expect(v.now!.state).toBe("ready");
    expect(v.now!.dues).toEqual({ [A]: "2026-12-04" });
  });

  it("is unavailable without a document, and says so when the read fails", async () => {
    const api: DuesApi = { read: vi.fn(async () => ({ kind: "unavailable" }) as const), set: vi.fn() };
    expect((await probe("", api)).now!.state).toBe("unavailable");
    expect(api.read).not.toHaveBeenCalled();
    expect((await probe("dok-1", api)).now!.state).toBe("unavailable");
  });

  it("sets and clears a day, and keeps what it showed when the write fails", async () => {
    const set = vi.fn<DuesApi["set"]>()
      .mockResolvedValueOnce({ kind: "saved", dues: { [A]: "2026-12-05" } })
      .mockResolvedValueOnce({ kind: "conflict" })
      .mockResolvedValueOnce({ kind: "saved", dues: {} });
    // A saved change makes every hook read again, so the fake server keeps what was saved.
    let server: Record<string, string> = {};
    const api: DuesApi = {
      read: vi.fn(async () => ({ kind: "ready", dues: server }) as const),
      set: vi.fn(async (documentId: string, nodeId: string, day: string | null) => { const r = await set(documentId, nodeId, day); if (r.kind === "saved") server = { ...r.dues }; return r; }),
    };
    const v = await probe("dok-1", api);
    let result = "";
    await act(async () => { result = await v.now!.set(A, "2026-12-05"); });
    expect(result).toBe("saved");
    expect(v.now!.dues).toEqual({ [A]: "2026-12-05" });
    await act(async () => { result = await v.now!.set(A, null); });
    expect(result).toBe("conflict");
    expect(v.now!.dues).toEqual({ [A]: "2026-12-05" });
    await act(async () => { result = await v.now!.set(A, null); });
    expect(v.now!.dues).toEqual({});
    expect(set).toHaveBeenNthCalledWith(1, "dok-1", A, "2026-12-05");
  });
});
