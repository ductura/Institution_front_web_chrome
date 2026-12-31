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
let resume: (round: number) => void;
let onFrameDenial: ((reason: WorkAccessLost) => void) | null = null;
vi.mock("@/client/live-reader", () => ({
  startLiveReader(options: LiveReaderOptions) { readers.push(options); return stop; },
}));
vi.mock("@/client/session-end", () => ({ watchSessionEnd: () => ({ ended: () => false, close: vi.fn() }) }));
vi.mock("../n06/WorkFrame", () => ({
  default: ({ onAccessLost, aside, resumeReturnedWork }: {
    aside: (facts: null) => ReactNode;
    resumeReturnedWork: (round: number) => void;
    onAccessLost: (reason: WorkAccessLost) => void;
  }) => {
    resume = resumeReturnedWork;
    onFrameDenial = onAccessLost;
    return h("div", null, h("article", { role: "document" }, "Sintetički tekst"), aside(null));
  },
}));
vi.mock("../mobile-review/MobileReview", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/teacher/SummaryCard", () => ({ useProcessSummary: () => ({ outcome: null }) }));
vi.mock("@/components/teacher/TeacherComments", () => ({ useComments: () => ({ outcome: null, load: vi.fn() }) }));
vi.mock("../text-elements/useTextElements", () => ({ useTextElements: () => ({ elements: null, unavailable: false }) }));
vi.mock("../n06/WorkFold", () => ({ default: () => null }));
vi.mock("./RoundButton", () => ({ RoundButton: () => null }));
vi.mock("./text-checks/TextChecksCard", () => ({ default: () => null }));
vi.mock("@/components/editor/mentor/milestones/WorkMentorSections", () => ({ WorkMentorSections: () => null }));
vi.mock("@/components/editor/mentor/work-state/ReadOnlyMentor", async () => ({
  ReadOnlyMentor: (await import("@/components/editor/mentor/work-state/MentorWorkState")).MentorWorkState,
}));
vi.mock("@/components/teacher/mentored-students/MentoredStudents", () => ({ MentoredStudents: () => null }));
vi.mock("@/client/consultation-records", () => ({ readConsultationVersions: async () => ({ versions: [], nextCursor: null }) }));
vi.mock("@/components/editor/mentor/timeline/work-timeline", async (original) => ({
  ...(await original<typeof import("@/components/editor/mentor/timeline/work-timeline")>()),
  readMilestones: async () => [],
}));
vi.mock("@/components/editor/mentor/work-state/after-stage", async (original) => ({
  ...(await original<typeof import("@/components/editor/mentor/work-state/after-stage")>()),
  readAfterStage: async () => ({ kind: "ok", stage: "defense_scheduled", defenseAt: "2099-12-10T09:00:00Z" }),
}));
vi.mock("./shown-revision", () => ({ useShownRevision: (_id: string, hash: string | null) => ({ revision: hash ? 2 : null, commentState: undefined, refresh: vi.fn() }) }));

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

it("shows the verified submission and defense date in Mentor before version history catches up", async () => {
  readers.length = 0;
  const host = document.createElement("div");
  const root = createRoot(host);
  const props = { documentId: "d1", workHref: "/aplikacija/nastavnik/rad/d1", session: { tag: "synthetic", at: 1 } };
  const submitted = { ...empty, document: { schemaVersion: 1, nodes: [] }, empty: false, hash: "a".repeat(64), submitted: true } as LiveView;
  try {
    await act(async () => { root.render(h(LiveWork, props)); });
    const display = (view: LiveView) => act(async () => { readers[0]!.onChange(view); });
    await display(empty);
    expect(host.textContent).not.toContain("Potvrda o predaji");
    await display(submitted);
    expect(host.textContent).toContain("Rad je predan");
    expect(host.textContent).toContain("Potvrda o predaji");
    expect(host.textContent).toContain("2099");
    await act(async () => { resume(2); });
    expect(host.textContent).not.toContain("Potvrda o predaji");
    expect(host.textContent).not.toContain("2099");
  } finally { act(() => root.unmount()); }
});
