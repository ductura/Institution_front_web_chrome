// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { teacherPeerReviewText as t } from "./messages.hr";

const { api, signIn } = vi.hoisted(() => ({ api: vi.fn(), signIn: vi.fn() }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("@/client/api", () => ({ createApi: () => api, goToSignIn: signIn }));
vi.mock("../n06/studio-sources", () => ({ readStudioSources: async () => [] }));
vi.mock("../n06/studio-sync", () => ({ studioSync: () => ({
  open: async () => ({ status: "ready", notes: {} }), dirty: () => false,
}) }));
const { default: StudioWorkspace } = await import("../n06/StudioWorkspace");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const assignmentId = "11111111-1111-4111-8111-111111111111";
const documentId = "22222222-2222-4222-8222-222222222222";
const reviewId = "33333333-3333-4333-8333-333333333333";
const ok = (body: object) => ({ ok: true, status: 200, body });
const round = { roundId: "r1", opensAt: "2026-12-01T08:00:00.000Z", dueAt: "2026-12-10T17:30:00.000Z",
  reviewsPerStudent: 1, rubrics: [{ key: "argument", label: "Argument" }] };
const button = (name: string) => Array.from(document.querySelectorAll("button")).find((b) =>
  b.textContent === name || b.getAttribute("aria-label") === name)!;
const click = async (control: HTMLElement) => { await act(async () => { control.click(); }); };

describe("the assignment's peer review from the teacher Studio", () => {
  let root: Root;
  const close = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    root = createRoot(document.body.appendChild(document.createElement("div")));
    vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => { fn(0); return 1; });
  });
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; vi.unstubAllGlobals(); });

  async function open() {
    await act(async () => {
      root.render(h(StudioWorkspace, { documentId, assignmentId, workHref: `/nastavnik/rad/${documentId}`, replayParagraph: "", visible: true, manuscript: { current: null },
        versions: [], outline: [], paper: "light", onClose: close, onTools: vi.fn(), onComment: () => false }));
    });
    const frame = document.querySelector("iframe")!;
    const port = { onmessage: null as null | ((event: MessageEvent) => void), postMessage: vi.fn(), close: vi.fn() };
    const ready = new MessageEvent("message", { source: frame.contentWindow, origin: "null", data: { type: "studio-ready" } });
    Object.defineProperty(ready, "ports", { value: [port] });
    await act(async () => { window.dispatchEvent(ready); });
    expect(api).not.toHaveBeenCalled();
    await act(async () => { port.onmessage!(new MessageEvent("message", {
      data: { type: "studio-peer", assignmentId: "ignore-this-id", author: "Ogledna", allocate: true },
    })); });
    expect(frame.hidden).toBe(true);
    return { frame, port };
  }

  it("uses only the host assignment, preserves confirmation and never sends identities to the Studio frame", async () => {
    let allocated = false;
    api.mockImplementation(async (route) => {
      switch (route) {
        case "peer-review.round.get": return ok({
          round: { ...round, allocatedAt: allocated ? "2026-12-02T10:00:00.000Z" : null },
          state: allocated ? "open" : "not_allocated", submittedWorks: 6, minSubmissions: 5,
        });
        case "peer-review.teacher-overview.get": return ok({ allocations: allocated ? [{
          reviewId, state: "submitted", reviewer: { id: "a", givenName: "Ana", familyName: "Probna" },
          author: { id: "b", givenName: "Ivo", familyName: "Ogledni" },
        }] : [] });
        case "peer-review.allocate.post": allocated = true; return ok({ allocated: 6 });
        default: throw Error(route);
      }
    });
    const { frame, port } = await open();
    const hiddenOnResume: HTMLElement["hidden"][] = [];
    port.postMessage.mockImplementation((message: { type: string }) => {
      if (message.type === "studio-resume") hiddenOnResume.push(frame.hidden);
    });
    expect(api.mock.calls.map(([id]) => id)).toEqual(["peer-review.round.get", "peer-review.teacher-overview.get"]);
    await click(button(t.allocate.button));
    expect(allocated).toBe(false);
    const confirmation = document.querySelector("dialog dialog")!;
    await act(async () => { confirmation.dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(allocated).toBe(false);
    expect(close).not.toHaveBeenCalled();
    expect(frame.hidden).toBe(true);
    await click(button(t.allocate.button));
    await click(button(t.allocate.confirmYes));
    expect(allocated).toBe(true);
    expect(document.body.textContent).toContain("Ana Probna");
    expect(document.body.textContent).toContain("Ivo Ogledni");
    expect(document.body.textContent).toContain(t.overview.unreadable);
    await click(button("Osvježi dodjele"));
    expect(api.mock.calls.filter(([id]) => id === "peer-review.teacher-overview.get")).toHaveLength(3);
    for (const [, input] of api.mock.calls) expect(input.params).toEqual({ assignmentId });
    await click(button("‹ Natrag u Studio"));
    expect(frame.hidden).toBe(false);
    expect(port.postMessage).toHaveBeenLastCalledWith({ type: "studio-resume", from: "peer" });
    expect(hiddenOnResume).toEqual([false]);
    expect(JSON.stringify(port.postMessage.mock.calls)).not.toMatch(/Probna|Ogledni|11111111-1111|33333333-3333/);
    expect(close).not.toHaveBeenCalled();
  });

  it("keeps a private moderation attempt in the teacher dialog and cancels without sending", async () => {
    api.mockImplementation(async (route) => {
      switch (route) {
        case "peer-review.round.get": return ok({
          round: { ...round, moderated: true, allocatedAt: "2026-12-02T10:00:00.000Z" },
          state: "open", submittedWorks: 6, minSubmissions: 5,
        });
        case "peer-review.teacher-overview.get": return ok({ allocations: [{
          reviewId, state: "submitted", moderated: true, moderation: "awaiting",
          reviewer: { id: "a", givenName: "Ana", familyName: "Probna" },
          author: { id: "b", givenName: "Ivo", familyName: "Ogledni" },
        }] });
        case "peer-review.review.get": return ok({
          reviewId, moderation: "awaiting", submittedAt: "2026-12-03T10:00:00.000Z",
          byRubric: [{ key: "argument", label: "Argument", text: "Pojedinosti osvrta." }],
          general: null, reason: null, response: null,
        });
        default: throw Error(route);
      }
    });
    const { frame, port } = await open();
    await click(button(t.moderation.open));
    const review = document.querySelector("dialog dialog")!;
    expect(review.textContent).toContain("Pojedinosti osvrta.");
    expect(review.textContent).toContain("Ana Probna");
    await act(async () => { review.dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(document.querySelector("dialog dialog")).toBeNull();
    expect(api.mock.calls.some(([id]) => id === "peer-review.moderation.post")).toBe(false);
    expect(frame.hidden).toBe(true);
    await click(button("‹ Natrag u Studio"));
    expect(JSON.stringify(port.postMessage.mock.calls)).not.toMatch(/Probna|Ogledni|Pojedinosti osvrta|11111111-1111|33333333-3333/);
    expect(close).not.toHaveBeenCalled();
  });

  it("honours denied access without exposing the round or any allocation and returns to the same frame", async () => {
    api.mockResolvedValue({ ok: false, status: 403, code: "forbidden" });
    const { frame } = await open();
    expect(document.querySelector('[role=alert]')?.textContent).toContain("Nemate pristup");
    expect(document.querySelector("form")).toBeNull();
    expect(document.querySelector("[data-testid=allocation]")).toBeNull();
    await act(async () => { document.querySelector("dialog")!.dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(frame.hidden).toBe(false);
    expect(close).not.toHaveBeenCalled();
  });
});
