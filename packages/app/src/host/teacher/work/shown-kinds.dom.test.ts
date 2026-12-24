// @vitest-environment jsdom
// ARH-C2: which revision the text page, and the page of slides and sheets, call the shown one. Invented data only.
import { act, createElement as h, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";

import type { LiveReaderOptions, LiveView } from "@/client/live-reader";
import { LiveWork, TeacherWorkPage } from "./pages";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const seen = vi.hoisted(() => ({ readers: [] as unknown[], asked: vi.fn(), below: null as number | null }));
const REVISIONS: Record<string, number> = { "hash-a": 4, "hash-b": 9 };

vi.mock("@/client/live-reader", () => ({ startLiveReader: (options: LiveReaderOptions) => { seen.readers.push(options); return vi.fn(); } }));
vi.mock("@/client/session-end", () => ({ watchSessionEnd: () => ({ ended: () => false, close: vi.fn() }) }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../../pages", () => ({ useTeacherRead: () => [{ kind: "ready", value: { tag: "synthetic", at: 1 } }, vi.fn()] }));
vi.mock("../n06/WorkFrame", () => ({ default: () => h("article") }));
vi.mock("../mobile-review/MobileReview", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/teacher/SummaryCard", () => ({ useProcessSummary: () => ({ outcome: null }) }));
vi.mock("@/components/teacher/TeacherComments", () => ({ useComments: () => ({ outcome: null, load: vi.fn() }) }));
vi.mock("../text-elements/useTextElements", () => ({ useTextElements: () => ({ elements: null, unavailable: false }) }));
vi.mock("./shown-revision", () => ({
  useShownRevision: (_id: string, hash: string | null) => ({ revision: hash === null ? null : REVISIONS[hash] ?? null, commentState: undefined, refresh: vi.fn() }),
}));
vi.mock("./shown-submission", () => ({
  useShownSubmission: (documentId: string, options: { revision: number | null; snapshot: string }) => {
    seen.asked(documentId, options.revision, options.snapshot);
    return { target: { kind: "checking" }, href: "", recheck: vi.fn() };
  },
}));
vi.mock("./sheet/SheetReview", () => ({ SheetOrWork: ({ below }: { below: (shown: number | null) => ReactNode }) => below(seen.below) }));
vi.mock("../work-milestones/WorkMilestones", () => ({ WorkMilestones: () => null }));
vi.mock("./rubric/WorkGrade", () => ({ WorkGrade: () => null }));
vi.mock("./rubric/ExerciseRubricPublication", () => ({ ExerciseRubricPublication: () => null }));

beforeEach(() => { seen.readers.length = 0; seen.asked.mockClear(); });
const empty: LiveView = { document: null, empty: true, hash: null, connection: "live", submitted: false };

it("a text work calls the submission of the text on screen the shown one, and a draft or an unpublished submission none", async () => {
  const root = createRoot(document.createElement("div"));
  try {
    await act(async () => { root.render(h(LiveWork, { documentId: "d1", workHref: "/aplikacija/nastavnik/rad/d1", session: { tag: "synthetic", at: 1 } })); });
    const show = (view: Partial<LiveView>) => act(async () => { (seen.readers[0] as LiveReaderOptions).onChange({ ...empty, ...view }); });
    await show({ hash: "hash-a" });
    expect(seen.asked).toHaveBeenLastCalledWith("d1", null, "draft");
    await show({ hash: "hash-a", submitted: true });
    expect(seen.asked).toHaveBeenLastCalledWith("d1", 4, "hash-a");
    await show({ hash: "hash-b", submitted: true });
    expect(seen.asked).toHaveBeenLastCalledWith("d1", 9, "hash-b");
    await show({ hash: "hash-unknown", submitted: true });
    expect(seen.asked).toHaveBeenLastCalledWith("d1", null, "hash-unknown");
    await show({ hash: "hash-a", submitted: true, awaitingPublication: true } as Partial<LiveView>);
    expect(seen.asked).toHaveBeenLastCalledWith("d1", null, "hash-a");
  } finally { act(() => root.unmount()); }
});

it("the page of slides and sheets passes on the revision its reader shows", async () => {
  const root = createRoot(document.createElement("div"));
  try {
    for (const shown of [5, 2, null]) {
      seen.below = shown;
      await act(async () => { root.render(h(TeacherWorkPage, { documentId: "d1", view: "live", key: String(shown) } as never)); });
      expect(seen.asked.mock.lastCall!.slice(0, 2)).toEqual(["d1", shown]);
    }
  } finally { act(() => root.unmount()); }
});
