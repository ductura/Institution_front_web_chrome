// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import NoticePage from "./NoticePage";

const read = vi.hoisted(() => vi.fn());
vi.mock("@/client/student-notice", () => ({ readStudentNotice: read }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const notice = (assignmentId: string, title: string) => ({
  kind: "available", readAt: null, view: {
    assignmentId, title, versionNo: 1, templateVersion: 2, instructions: "Pročitajte upute prije početka.",
    opensAt: "2020-01-01T00:00:00.000Z", dueAt: "2099-01-01T00:00:00.000Z",
    workType: "essay", evidenceProfile: "basic", wordMin: 1000, wordMax: 2000,
    aiPolicy: "prohibited", aiPurposes: [], acknowledgedAt: null,
  },
});

it("removes the previous notice immediately and never carries its checkbox to a new assignment", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const show = (assignmentId: string) => act(async () => { root.render(createElement(NoticePage, { assignmentId })); });
  const checkbox = () => host.querySelector<HTMLInputElement>('input[type="checkbox"]');
  const first = notice("a", "Prva obavijest");
  const second = notice("b", "Druga obavijest");
  let finish!: (value: typeof second) => void;
  read.mockResolvedValueOnce(first).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  try {
    await show("a");
    act(() => checkbox()!.click());
    expect(checkbox()?.checked).toBe(true);
    await show("b");
    expect(host.textContent).not.toContain(first.view.title);
    expect(checkbox()).toBeNull();
    expect(host.querySelector("[data-testid=work-team-link]")).toBeNull();
    await act(async () => { finish(second); });
    expect(host.textContent).toContain(second.view.title);
    expect(checkbox()?.checked).toBe(false);
    expect(host.querySelector('button[type="submit"]')?.getAttribute("aria-disabled")).toBe("true");
    expect(host.querySelector("[data-testid=work-team-link]")?.getAttribute("href")).toContain("/zadatak/b/moj-tim");
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

it("writes nothing when the notice is only opened (P-9)", async () => {
  const methods: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    methods.push(init?.method ?? "GET");
    return new Response(null, { status: 503 });
  }));
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const first = notice("a", "Prva obavijest");
  read.mockResolvedValueOnce(first);
  try {
    await act(async () => { root.render(createElement(NoticePage, { assignmentId: "a" })); });
    expect(host.textContent).toContain(first.view.title);
    // The page reads the reader's settings; opening a notice is not a receipt.
    expect(methods.filter((method) => method !== "GET")).toEqual([]);
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
