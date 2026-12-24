// @vitest-environment jsdom
import { act, createElement as h, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { HostContext } from "../../context";
import { messagesHr as t } from "@/lib/i18n/messages.hr";
import WorkFrame from "./WorkFrame";
import type { FrameRead } from "./read";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const read = vi.hoisted(() => vi.fn<() => Promise<FrameRead>>());
vi.mock("./read", () => ({ readFrame: read }));
vi.mock("./task-context", () => ({ useTaskContext: () => null, taskHeading: () => "Rad" }));
vi.mock("../../shared/work-page/WorkPage", () => ({ WorkPage: ({ children }: { children: ReactNode }) => children }));
vi.mock("../revision", () => ({
  RevisionSection: ({ children }: { children: (slots: object) => ReactNode }) => children({}),
}));

const ready: FrameRead = { kind: "ready", facts: {
  state: "ceka", receipt: null, studentName: null, assignmentId: "a1", previousId: null, nextId: null,
} };
const markers = ["secret-body", "secret-comments", "secret-aside", "secret-changes", "secret-below"];
function mount() {
  const host = document.createElement("div");
  const root = createRoot(host);
  const onAccessLost = vi.fn();
  const render = (liveSubmitted = false) => act(async () => root.render(h(HostContext.Provider, { value: {
    base: "/aplikacija", page: { path: "/nastavnik/rad/[id]", label: "Rad", kind: "pending", roles: ["teacher"] },
    role: "teacher", institution: null,
  } }, h(WorkFrame, { documentId: "d1", gaps: [], liveSubmitted, onAccessLost,
    text: markers[0], comments: markers[1], aside: markers[2], changes: markers[3], below: markers[4] }))));
  return { host, onAccessLost, render, retry: () => act(async () => host.querySelector("button")!.click()),
    unmount: () => act(() => root.unmount()) };
}

it.each(["signedOut", "notFound"] as const)("removes earlier text and comments on %s while the live reader continues", async (kind) => {
  read.mockReset().mockResolvedValueOnce(ready).mockResolvedValueOnce({ kind }).mockResolvedValue({ kind: "unavailable" });
  const page = mount();
  try {
    await page.render();
    for (const marker of markers) expect(page.host.textContent).toContain(marker);
    await page.retry();
    expect(page.host.textContent).not.toContain("secret-");
    expect(page.host.textContent).toContain(t.liveView.connection[kind]);
    expect(page.onAccessLost).toHaveBeenCalledWith(kind);
    // A later stream event must not retry and fall back to the old body while offline.
    await page.render(true);
    expect(page.host.textContent).not.toContain("secret-");
    expect(read).toHaveBeenCalledTimes(2);
  } finally { page.unmount(); }
});

it("retains live content on transient failure and permits a retry", async () => {
  read.mockReset().mockResolvedValueOnce({ kind: "unavailable" }).mockResolvedValueOnce(ready)
    .mockResolvedValueOnce({ kind: "unavailable" });
  const page = mount();
  try {
    await page.render();
    expect(page.host.textContent).toContain("secret-body");
    await page.retry();
    expect(page.host.querySelector("[data-work-pending]")).not.toBeNull();
    await page.retry();
    for (const marker of markers) expect(page.host.textContent).toContain(marker);
    expect(page.onAccessLost).not.toHaveBeenCalled();
  } finally { page.unmount(); }
});
