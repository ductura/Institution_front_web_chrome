// @vitest-environment jsdom
import { act, createElement as h, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import type { LiveReaderOptions, LiveView } from "@/client/live-reader";
import { messagesHr as t } from "@/lib/i18n/messages.hr";
import type { WorkAccessLost } from "../n06/read";
import { LiveWork } from "./pages";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const readers: LiveReaderOptions[] = [];
const stop = vi.fn();
let onFrameDenial: ((reason: WorkAccessLost) => void) | null = null;
vi.mock("@/client/live-reader", () => ({
  startLiveReader(options: LiveReaderOptions) { readers.push(options); return stop; },
}));
vi.mock("@/client/session-end", () => ({ watchSessionEnd: () => ({ ended: () => false, close: vi.fn() }) }));
vi.mock("../n06/WorkFrame", () => ({
  default: ({ onAccessLost }: { onAccessLost: (reason: WorkAccessLost) => void }) => {
    onFrameDenial = onAccessLost;
    return h("article", { role: "document" }, "Sintetički tekst");
  },
}));
vi.mock("../mobile-review/MobileReview", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/teacher/SummaryCard", () => ({ useProcessSummary: () => ({ outcome: null }) }));
vi.mock("@/components/teacher/TeacherComments", () => ({ useComments: () => ({ outcome: null, load: vi.fn() }) }));
vi.mock("../text-elements/useTextElements", () => ({ useTextElements: () => ({ elements: null, unavailable: false }) }));
vi.mock("./shown-revision", () => ({ useShownRevision: () => ({ revision: null, commentState: undefined, refresh: vi.fn() }) }));

const empty: LiveView = { document: null, empty: true, hash: null, connection: "live", submitted: false };
const scenario = [
  ["live", "notFound"], ["live", "signedOut"], ["frame", "notFound"], ["frame", "signedOut"],
] as const;

it.each(scenario)("%s denial (%s) removes the reader and stops its subscription", async (source, reason) => {
  readers.length = 0;
  stop.mockClear();
  onFrameDenial = null;
  const host = document.createElement("div");
  const root = createRoot(host);
  const props = { documentId: "d1", workHref: "/aplikacija/nastavnik/rad/d1", session: { tag: "synthetic", at: 1 } };
  try {
    await act(async () => { root.render(h(LiveWork, props)); });
    const reader = readers[0]!;
    await act(async () => { reader.onChange({ ...empty, connection: "retrying" }); });
    expect(host.querySelector('[role="document"]')?.textContent).toBe("Sintetički tekst");
    expect(stop).not.toHaveBeenCalled();
    await act(async () => {
      if (source === "live") reader.onChange({ ...empty, connection: reason });
      else onFrameDenial!(reason);
    });
    expect(host.querySelector('[role="document"]')).toBeNull();
    expect(host.textContent?.split(t.liveView.connection[reason])).toHaveLength(2);
    expect(host.textContent).not.toContain("Sintetički tekst");
    expect(stop).toHaveBeenCalledTimes(1);
    await act(async () => { reader.onChange(empty); });
    expect(host.querySelector('[role="document"]')).toBeNull();
    expect(stop).toHaveBeenCalledTimes(1);
  } finally { act(() => root.unmount()); }
});
