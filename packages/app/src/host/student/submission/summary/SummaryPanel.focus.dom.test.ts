// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import SummaryPanel, { type SummaryPanelProps } from "./SummaryPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ready: SummaryPanelProps["summary"] = {
  kind: "ready",
  summary: {
    summaryFormat: "ductus-process-summary-v1",
    sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 0, items: [] },
    pastes: { evidenceKind: "observed", listedAboveCharacters: 200, smallerCount: 0, listed: [] },
    gaps: { evidenceKind: "observed", items: [] }, recordState: "complete",
  },
};

it.each(["heading", "other", "retry", "leave after retry"] as const)("NF-3 PR-18: preserves focus on %s when the receipt summary arrives", async (where) => {
  const other = document.body.appendChild(document.createElement("button"));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onRetry = vi.fn();
  const render = (summary: SummaryPanelProps["summary"]) => act(async () => {
    root.render(h(SummaryPanel, {
      summary, notes: { kind: "ready", notes: [] }, submitted: true, confirmed: true, online: true,
      workHref: "/student/radni-prostor/a-1", onRetry, onAddNote: vi.fn(), onNoteAdded: vi.fn(),
    }));
  });
  try {
    await render({ kind: "loading" });
    const heading = host.querySelector<HTMLElement>("#sb-sum-h")!;
    expect(heading.closest("section")?.getAttribute("aria-busy")).toBe("true");
    // ReceiptScreen focuses the title once, when the student opens the summary.
    heading.tabIndex = -1;
    heading.focus();
    if (where === "retry" || where === "leave after retry") {
      await render({ kind: "error" });
      expect(document.activeElement).toBe(heading);
      const retry = host.querySelector<HTMLButtonElement>("button")!;
      retry.focus();
      act(() => retry.click());
      expect(onRetry).toHaveBeenCalledOnce();
      await render({ kind: "loading" });
      expect(document.activeElement).toBe(heading);
    }
    const moved = where === "other" || where === "leave after retry";
    if (moved) other.focus();
    await render(ready);
    expect(document.activeElement).toBe(moved ? other : heading);
    expect(host.querySelector("#sb-sum-h")).toBe(heading);
    expect(heading.closest("section")?.hasAttribute("aria-busy")).toBe(false);
  } finally {
    act(() => root.unmount());
    host.remove();
    other.remove();
  }
});
