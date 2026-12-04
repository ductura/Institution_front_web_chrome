// @vitest-environment jsdom
// B20 / C-16 / §2.1 Rokovi: Rok dorade in the left panel reads work.revision-due.get through src/client.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { RevisionDueResult } from "../../../../../../src/client/revision-due.ts";
import { Deadlines } from "./LeftSectionsHost";
import { leftHr } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const NOW = new Date(2026, 10, 22, 10, 0);

describe("Rok dorade from the route", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; localStorage.clear(); });
  const show = async (read: (id: string) => Promise<RevisionDueResult>, documentId: string | null = "dok-1") => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(createElement(Deadlines, { workId: "rad-1", documentId: documentId ?? undefined, now: NOW, readRevision: read })); });
    return host.textContent ?? "";
  };

  it("shows the open round with its date and the days to it", async () => {
    const read = vi.fn(async (): Promise<RevisionDueResult> => ({ kind: "ready", returned: { round: 2, revisionDueAt: "2026-11-25T22:59:00.000Z", returnedAt: "2026-11-20T10:00:00.000Z" } }));
    const text = await show(read);
    expect(text).toContain(leftHr.deadlines.revisionOpen(2, "25. 11. 2026., 23:59, za 3 dana"));
    expect(read).toHaveBeenCalledWith("dok-1");
  });
  it("says so when a round is open without a date", async () => {
    const text = await show(async () => ({ kind: "ready", returned: { round: 1, revisionDueAt: null, returnedAt: "2026-11-20T10:00:00.000Z" } }));
    expect(text).toContain(leftHr.deadlines.revisionNoDate(1));
  });
  it("says there is no rework when nothing was sent back", async () => {
    expect(await show(async () => ({ kind: "ready", returned: null }))).toContain(leftHr.deadlines.revisionNone);
  });
  it("says so when the read failed", async () => {
    expect(await show(async () => ({ kind: "unavailable" }))).toContain(leftHr.deadlines.revisionUnavailable);
  });
  it("says so when the session ended", async () => {
    expect(await show(async () => ({ kind: "signedOut" }))).toContain(leftHr.deadlines.revisionSignedOut);
  });
  it("says so when the read throws", async () => {
    expect(await show(async () => { throw new Error("x"); })).toContain(leftHr.deadlines.revisionUnavailable);
  });
  it("reads nothing while there is no document yet", async () => {
    const read = vi.fn(async (): Promise<RevisionDueResult> => ({ kind: "ready", returned: null }));
    expect(await show(read, null)).toContain(leftHr.deadlines.revisionUnavailable);
    expect(read).not.toHaveBeenCalled();
  });
});
