// @vitest-environment jsdom
// NTE-KLG-3 on the screen: a proposal first, the complete memberships sent only after the confirmation.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import AutoSplit from "./AutoSplit";
import { teachingTeamHr as text } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const view = {
  role: "holder", holderId: "h", assistants: [], assistantIds: [],
  groups: [{ id: "g1", name: "Grupa 1", assistantIds: ["a1"] }, { id: "g2", name: "Grupa 2", assistantIds: [] }],
  students: [{ id: "s1", name: "Alić Mia", groupId: "g1" }, { id: "s2", name: "Babić Ivan", groupId: null }, { id: "s3", name: "Čović Ana", groupId: null }],
} as never;

describe("AutoSplit", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const mount = async (v: unknown, port: unknown, save: unknown, busy = false) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(AutoSplit, { view: v as never, port: port as never, save: save as never, busy })); });
    return host;
  };
  const press = async (host: HTMLElement, label: string | RegExp) => {
    const button = [...host.querySelectorAll("button")].find((b) => (typeof label === "string" ? b.textContent === label : label.test(b.textContent ?? "")))!;
    await act(async () => { button.click(); });
  };

  it("shows the proposal, sends nothing before the confirmation, then replaces each changed group keeping its assistants", async () => {
    const saveGroup = vi.fn(async () => ({ kind: "saved" as const }));
    const save = vi.fn(async (action: () => Promise<{ kind: string }>) => { await action(); });
    const host = await mount(view, { saveGroup }, save);
    await press(host, /Podijeli automatski/);
    expect(host.textContent).toContain("Grupa 2: 1 student (Babić Ivan)");
    expect(host.textContent).toContain("Grupa 1: 1 student (Čović Ana)");
    expect(save).not.toHaveBeenCalled();
    await press(host, text.splitConfirm);
    expect(save).toHaveBeenCalledWith(expect.any(Function), text.splitDone);
    expect(saveGroup.mock.calls).toEqual([["g1", ["a1"], ["s1", "s3"]], ["g2", [], ["s2"]]]);
  });

  it("stops at the first refused group and passes that answer on", async () => {
    const saveGroup = vi.fn(async () => ({ kind: "conflict" as const }));
    let answer: unknown;
    const save = vi.fn(async (action: () => Promise<unknown>) => { answer = await action(); });
    const host = await mount(view, { saveGroup }, save);
    await press(host, /Podijeli automatski/);
    await press(host, text.splitConfirm);
    expect(saveGroup).toHaveBeenCalledTimes(1);
    expect(answer).toEqual({ kind: "conflict" });
  });

  it("sends nothing on cancel, and says why there is nothing to do without groups or ungrouped students", async () => {
    const saveGroup = vi.fn();
    const host = await mount(view, { saveGroup }, vi.fn());
    await press(host, /Podijeli automatski/);
    await press(host, text.splitCancel);
    expect(host.querySelector("ul")).toBeNull();
    expect(saveGroup).not.toHaveBeenCalled();
    act(() => root?.unmount());
    expect((await mount({ ...(view as object), groups: [] }, { saveGroup }, vi.fn())).textContent).toBe(text.splitNoGroups);
    act(() => root?.unmount());
    expect((await mount({ ...(view as object), students: [] }, { saveGroup }, vi.fn())).textContent).toBe(text.splitNobody);
  });

  it("is disabled while another save is busy", async () => {
    const host = await mount(view, {}, vi.fn(), true);
    expect([...host.querySelectorAll("button")].every((b) => b.disabled)).toBe(true);
  });
});
