// @vitest-environment jsdom
import { act, createElement as h, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { HostContext } from "../../context";
import type { Facts } from "../../teacher/n06/model";
import { workFrameMessages as text } from "../../teacher/n06/messages.hr";
import type { StudioSlots } from "../../teacher/n06/StudioFrame";
import WorkFrame from "../../teacher/n06/WorkFrame";
import { openingView } from "./opening-view";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const frame = vi.hoisted(() => ({ facts: null as Facts | null }));
vi.mock("../../teacher/n06/read", () => ({ readFrame: async () => ({ kind: "ready", facts: frame.facts }) }));
vi.mock("../../teacher/n06/task-context", () => ({ useTaskContext: () => null, taskHeading: () => "Rad" }));
vi.mock("../../teacher/n06/LiveShell", () => ({ default: () => "draft" }));
vi.mock("../../teacher/n06/StudioFrame", () => ({ default: () => "submission" }));
vi.mock("../../shared/work-page/WorkPage", () => ({ WorkPage: ({ children }: { children: ReactNode }) => children }));
vi.mock("../../teacher/revision", () => ({
  RevisionSection: ({ children }: { children: (slots: object) => ReactNode }) => children({}),
}));

const receipt: NonNullable<Facts["receipt"]> = {
  version: 3, submittedAt: "2026-11-02T10:00:00Z", dueAt: "2026-11-03T10:00:00Z", afterDeadline: false, record: "continuous",
};
const snapshot = (revision: number) => ({ revision, paragraphWords: 20 });
const submitted = { readable: true, studioEdition: 3, shownSubmission: snapshot(3) };
const facts: Facts = { state: "predano", receipt, studentName: null, assignmentId: "a1", previousId: null, nextId: null };
const input = { role: "teacher", stale: false, started: true, liveSubmitted: true, facts, reader: submitted } as const;

async function renderedView(next: { facts: Facts; reader: StudioSlots; started: boolean; liveSubmitted: boolean }) {
  frame.facts = next.facts;
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    await act(async () => root.render(h(HostContext.Provider, { value: {
      base: "/aplikacija", page: { path: "/nastavnik/rad/[id]", label: "Rad", kind: "pending", roles: ["teacher"] },
      role: "teacher", institution: null,
    } },
      h(WorkFrame, { documentId: "d1", gaps: [], text: "Rad", aside: null, started: next.started, liveSubmitted: next.liveSubmitted, ...next.reader }))));
    const pending = host.querySelector("[data-work-pending]");
    if (pending) {
      expect([...pending.querySelectorAll("button")].map((button) => button.textContent)).toContain(text.retry);
      expect(pending.querySelector(`[role="region"][aria-label="${text.sheetLabel}"]`)?.textContent).toBe("Rad");
      return "pending";
    }
    if (host.textContent?.includes(text.notStarted)) return "start";
    return host.textContent;
  } finally { act(() => root.unmount()); }
}

it.each([
  { state: "nije_predano", reader: { readable: true, studioEdition: "live" } },
  { state: "nije_predano", reader: { emptyDraft: true, studioEdition: "live" } },
  { state: "predano", reader: submitted },
  { state: "nakon_roka", reader: submitted },
  { state: "predano", reader: { ...submitted, studioEdition: 2, shownSubmission: snapshot(2) } },
] as const)("matches WorkFrame for $state and $reader", async ({ state, reader }) => {
  const liveSubmitted = state !== "nije_predano";
  const next = { ...input, facts: { ...facts, state, receipt: liveSubmitted ? receipt : null }, liveSubmitted, reader };
  expect(openingView(next).view).toBe(liveSubmitted ? "submission" : "draft");
  expect(await renderedView(next)).toBe(openingView(next).view);
});

it.each([
  { ...input, facts: { ...facts, state: "ceka" as const } },
  { ...input, facts: { ...facts, receipt: null } },
  { ...input, liveSubmitted: false },
  { ...input, reader: { ...submitted, shownSubmission: snapshot(2) } },
  { ...input, reader: { ...submitted, readable: false } },
  { ...input, reader: { ...submitted, emptyDraft: true } },
  { ...input, facts: { ...facts, state: "nije_predano" as const, receipt: null } },
  { ...input, reader: { readable: true, studioEdition: 3 } },
  { ...input, reader: { ...submitted, studioEdition: null } },
] as const)("waits for consistent reader and frame facts %#", async (next) => {
  expect(await renderedView(next)).toBe("pending");
  expect(openingView(next).view).toBe("pending");
});

it("keeps an unstarted work outside the editor", async () => {
  const next = { ...input, started: false, facts: { ...facts, state: "nije_predano" as const, receipt: null },
    liveSubmitted: false, reader: {} };
  expect(openingView(next).view).toBe("start");
  expect(await renderedView(next)).toBe("start");
});

it("never binds a historical, stale or unstarted view to the latest receipt", () => {
  const withId = { ...input, facts: { ...facts, receipt: { ...receipt, submissionId: "B" } } };
  expect(openingView(withId)).toEqual({ view: "submission", visibleSubmissionId: "B" });
  expect(openingView({ ...withId, started: false })).toEqual({ view: "start", visibleSubmissionId: null });
  expect(openingView({ ...withId, stale: true })).toEqual({ view: "submission", visibleSubmissionId: null });
  expect(openingView({ ...withId, reader: { ...submitted, studioEdition: 2, shownSubmission: snapshot(2) } }))
    .toEqual({ view: "submission", visibleSubmissionId: null });
  expect(openingView({ ...withId, reader: { ...submitted, shownSubmission: snapshot(2) } }))
    .toEqual({ view: "pending", visibleSubmissionId: null });
  expect(openingView(input)).toEqual({ view: "submission", visibleSubmissionId: null });
});

it("waits for the first returned draft, then binds only the resubmitted receipt", () => {
  const returned = { ...input, facts: { ...facts, state: "nije_predano" as const, receipt: null,
    revisionDue: { round: 1, dueAt: null } } };
  expect(openingView(returned)).toEqual({ view: "pending", visibleSubmissionId: null });
  const draft = { ...returned, reader: { studioEdition: "live" as const, readable: true }, liveSubmitted: false };
  expect(openingView(draft)).toEqual({ view: "draft", visibleSubmissionId: null });
  const next = { ...input, facts: { ...facts, receipt: { ...receipt, submissionId: "B", version: 4 } } };
  expect(openingView(next)).toEqual({ view: "submission", visibleSubmissionId: null });
  expect(openingView({ ...next, reader: { ...submitted, studioEdition: 4, shownSubmission: snapshot(4) } }))
    .toEqual({ view: "submission", visibleSubmissionId: "B" });
});

it("keeps the hand-in view while the names are not shown, without a return target", async () => {
  const hidden = { ...input, facts: { ...facts, receipt: null, withheld: { version: 3, record: "continuous" as const } } };
  expect(openingView(hidden)).toEqual({ view: "submission", visibleSubmissionId: null });
  expect(await renderedView(hidden)).toBe("submission");
  const waiting = { ...hidden, facts: { ...hidden.facts, withheld: { version: 3, record: null } } };
  expect(openingView(waiting).view).toBe("pending");
  expect(await renderedView(waiting)).toBe("pending");
});
