// @vitest-environment jsdom
// "Kako vidi nastavnik": the Mentor panel (MentorTab and the shared ThreadCard) read-only: cards, replies, place, states.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TeacherViewMentor } from "./TeacherViewMentor";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const host = document.createElement("div");
document.body.append(host);
afterEach(() => { act(() => root?.unmount()); root = null; host.replaceChildren(); });

const range = { nodeId: "n1", start: 0, end: 5 };
const thread = (number: number, state: "open" | "answered" | "resolved", withRange = true) => ({
  placed: {
    range: withRange ? range : null, pending: false,
    thread: {
      id: `nit-${number}`, number, state, kind: "must",
      anchor: { nodeId: "n1", startHint: 0, endHint: 5, quote: "Uvodni", prefix: "", suffix: "" }, revision: null,
      comments: [
        { id: `k-${number}`, body: `Dopunite primjer ${number}.`, isOwn: false, role: "teacher", createdWindow: "2026-11-20T10:00:00.000Z", deletedWindow: null },
        { id: `o-${number}`, body: "Dopunjeno.", isOwn: true, role: "student", createdWindow: "2026-11-20T11:00:00.000Z", deletedWindow: null },
      ],
    },
  },
});

const render = (props: Record<string, unknown>) => {
  root = createRoot(host);
  act(() => root!.render(h(TeacherViewMentor, props as never)));
};
const q = (sel: string) => host.querySelector<HTMLElement>(sel);

describe("TeacherViewMentor", () => {
  it("draws every comment as the shared card inside the Mentor panel, with replies and no write controls", () => {
    const show = vi.fn();
    render({ outcome: { kind: "ok", threads: [] }, placed: [thread(1, "open").placed, thread(2, "resolved").placed], show });
    expect(q("[data-mentor-tab]")).not.toBeNull();
    expect(host.querySelectorAll("[data-cid]")).toHaveLength(2);
    expect(q('[data-cid="nit-1"]')!.textContent).toContain("Dopunite primjer 1.");
    expect(q('[data-cid="nit-1"]')!.textContent).toContain("Dopunjeno.");
    expect(q('[data-cid="nit-2"]')!.getAttribute("data-resolved")).not.toBeNull();
    expect(host.querySelector("textarea")).toBeNull();
    expect(host.textContent).not.toContain("·");
  });

  it("shows the place in the text from the quote", () => {
    const show = vi.fn();
    render({ outcome: { kind: "ok", threads: [] }, placed: [thread(1, "open").placed], show });
    act(() => { q('[data-cid="nit-1"] [data-card-quote]')!.click(); });
    expect(show).toHaveBeenCalledWith(range);
  });

  it("keeps a comment whose place was lost, with a note and no quote button", () => {
    render({ outcome: { kind: "ok", threads: [] }, placed: [thread(1, "open", false).placed], show: vi.fn() });
    expect(q('[data-cid="nit-1"]')).not.toBeNull();
    expect(q('[data-cid="nit-1"] button[data-card-quote]')).toBeNull();
  });

  it("states loading, an unavailable list and an empty list in the panel's own empty state", () => {
    render({ outcome: null, placed: [], show: vi.fn() });
    expect(q(".rail-empty")).not.toBeNull();
    act(() => root!.render(h(TeacherViewMentor, { outcome: { kind: "forbidden" }, placed: [], show: vi.fn() } as never)));
    expect(q(".rail-empty")).not.toBeNull();
    act(() => root!.render(h(TeacherViewMentor, { outcome: { kind: "ok", threads: [] }, placed: [], show: vi.fn() } as never)));
    expect(q(".rail-empty")).not.toBeNull();
    expect(host.querySelectorAll("[data-cid]")).toHaveLength(0);
  });
});
