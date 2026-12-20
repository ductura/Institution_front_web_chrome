// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { CourseTeachingTeam } from "./TeachingTeam";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const port = vi.hoisted(() => ({ read: vi.fn(), saveGroup: vi.fn() }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../../../../../../src/client/teaching-team", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../../../../../src/client/teaching-team")>(),
  createTeachingTeam: () => port,
}));

it("expands the requested group, protects edits and updates the overview only with refreshed membership", async () => {
  const view = {
    role: "holder", holderId: "h", assistants: [{ id: "a", name: "Suradnik" }], assistantIds: ["a"],
    groups: [{ id: "g1", name: "Grupa A", assistantIds: [] }, { id: "g2", name: "Grupa B", assistantIds: ["a"] }],
    students: [{ id: "s1", name: "Student A", groupId: "g1" }, { id: "s2", name: "Student B", groupId: null }],
  };
  const changed = { ...view, students: [view.students[0], { ...view.students[1], groupId: "g2" }] };
  port.read.mockResolvedValueOnce({ kind: "ready", view }).mockResolvedValueOnce({ kind: "ready", view: changed });
  port.saveGroup.mockResolvedValue({ kind: "saved" });
  const host = document.createElement("div");
  const root = createRoot(host);
  const onTeamChange = vi.fn();
  const button = (label: string) => [...host.querySelectorAll("button")].find(b => b.textContent?.startsWith(label))!;
  const click = async (label: string) => { await act(async () => button(label).click()); };
  try {
    await act(async () => root.render(h(CourseTeachingTeam, { courseId: "c", courseName: "Seminar", onTeamChange })));
    await click("Nastavni tim");
    expect(onTeamChange).toHaveBeenCalledWith(view);
    await click("Grupa B");
    expect(button("Grupa B").getAttribute("aria-expanded")).toBe("true");
    const editor = host.querySelector('[aria-expanded="true"] + div:not([hidden]) fieldset:last-of-type')!;
    expect(editor.textContent).toContain("Student B");
    expect(editor.textContent).not.toContain("Student A");
    await act(async () => editor.querySelector("input")!.click());
    expect(button("Grupa A").disabled).toBe(true);
    expect(onTeamChange).toHaveBeenCalledTimes(1);
    await click("Spremi raspored grupe");
    expect(port.saveGroup).toHaveBeenCalledWith("g2", ["a"], ["s2"]);
    expect(onTeamChange).toHaveBeenLastCalledWith(changed);
    expect(onTeamChange).toHaveBeenCalledTimes(2);
  } finally { act(() => root.unmount()); }
});
