// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import FeedbackHistoryPage from "./FeedbackHistoryPage";
import { feedbackHistoryText as t } from "./messages.hr";
import type { FeedbackDeps } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const A = "a0000000-0000-4000-8000-000000000001";

let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.body.appendChild(document.createElement("div")); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

function deps(over: Partial<FeedbackDeps> = {}): FeedbackDeps {
  return {
    history: async () => ({ kind: "ready", history: { withdrawalAllowed: true, dueAt: "2027-01-31T22:59:00.000Z", events: [
      { kind: "submission", id: "e1", attempt: 1, submissionId: "s1", revision: 1, at: "2027-01-10T10:00:00.000Z", afterDeadline: false },
      { kind: "submission", id: "e2", attempt: 2, submissionId: "s2", revision: 2, at: "2027-01-20T10:00:00.000Z", afterDeadline: true },
    ] } }),
    returns: async () => ({ kind: "ready", returns: [{ id: "r1", documentId: "rad-1", comment: "Dopuni zaključak.", dueAt: null, at: "2027-01-12T10:00:00.000Z" }] }),
    document: async () => ({ kind: "ready", documentId: "rad-1" }),
    published: async () => ({ kind: "empty" }),
    ...over,
  };
}
async function mount(d: FeedbackDeps) {
  await act(async () => {
    root.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page: PAGES[0] as Page, role: "student", institution: null } }, createElement(FeedbackHistoryPage, { assignmentId: A, deps: d })));
  });
}

describe("Povratne informacije", () => {
  it("shows the versions newest first, each with its own feedback or a line that there is none", async () => {
    await mount(deps());
    expect([...host.querySelectorAll("[data-feedback-version]")].map((v) => v.getAttribute("data-feedback-version"))).toEqual(["2", "1"]);
    const [second, first] = [...host.querySelectorAll("[data-feedback-version]")];
    expect(second?.textContent).toContain(t.noFeedback);
    expect(second?.textContent).toContain(t.afterDeadline);
    expect(first?.textContent).toContain("Dopuni zaključak.");
    expect(first?.textContent).toContain(t.noDue);
  });

  it("says when nothing is submitted or returned yet", async () => {
    await mount(deps({ history: async () => ({ kind: "ready", history: { withdrawalAllowed: true, dueAt: "2027-01-31T22:59:00.000Z", events: [] } }), returns: async () => ({ kind: "ready", returns: [] }) }));
    expect(host.textContent).toContain(t.empty);
  });

  it("offers sign-in back to this page when signed out", async () => {
    await mount(deps({ history: async () => ({ kind: "session-expired" }) }));
    const signIn = [...host.querySelectorAll("a")].find((a) => a.textContent === t.signIn);
    expect(signIn?.getAttribute("href")).toContain(encodeURIComponent(`/student/radni-prostor/${A}/povratno`));
  });

  it("says a failed read is unavailable and reads again on request", async () => {
    let calls = 0;
    const history = vi.fn(async () => (calls++ === 0 ? { kind: "nepoznato" as const } : { kind: "ready" as const, history: { withdrawalAllowed: true, dueAt: "2027-01-31T22:59:00.000Z", events: [] } }));
    await mount(deps({ history }));
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.unavailable);
    const retry = [...host.querySelectorAll("button")].find((b) => b.textContent === t.retry);
    await act(async () => { retry!.click(); });
    expect(history).toHaveBeenCalledTimes(2);
  });
});
