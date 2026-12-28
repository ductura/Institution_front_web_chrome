// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { requestWorkCompare, requestWorkHistory } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import { fakeTimeMachinePort } from "../../student/time-machine/fake-port";
import { WorkHistoryHost } from "./WorkHistoryHost";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Record module evaluation, not only whether a closed dialog rendered any HTML.
const loaded = vi.hoisted(() => [] as string[]);
vi.mock("./WorkHistoryDialog", () => {
  loaded.push("history");
  return { WorkHistoryDialog: ({ open }: { open: boolean }) => open ? "Povijest" : null };
});
vi.mock("../compare/SubmissionCompareDialog", () => {
  loaded.push("comparison");
  return { SubmissionCompareDialog: () => "Usporedba" };
});

it("keeps history and comparison separate until each is requested", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const settle = () => act(async () => { await vi.dynamicImportSettled(); });
  try {
    await act(async () => {
      root.render(createElement(WorkHistoryHost, { documentId: "dok-1", replayHref: "/r", port: fakeTimeMachinePort() }));
    });
    await settle();
    expect(loaded).toEqual([]);

    await act(async () => { expect(requestWorkCompare()).toBe(true); });
    await settle();
    expect(loaded).toEqual(["comparison"]);
    expect(host.textContent).toBe("Usporedba");

    await act(async () => { expect(requestWorkHistory()).toBe(true); });
    await settle();
    expect(loaded).toEqual(["comparison", "history"]);
    expect(host.textContent).toBe("Povijest");
  } finally {
    act(() => root.unmount());
  }
});
