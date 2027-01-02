// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { CourseTeachingTeam, TeachingTeamContent } from "./TeachingTeam";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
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
    expect(host.querySelector("dialog[open]")).not.toBeNull();
    // The team editor toggle and the dialog header both say “Zatvori” while editing.
    const toggle = button("Uredi tim");
    await act(async () => toggle.click());
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.textContent).toBe("Zatvori");
    expect(button("Grupa B").closest("[hidden]")).not.toBeNull();
    await act(async () => toggle.click());
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector("dialog[open]")).not.toBeNull();
    expect(button("Grupa B").closest("[hidden]")).toBeNull();
    await click("Grupa B");
    expect(button("Grupa B").getAttribute("aria-expanded")).toBe("true");
    const editor = host.querySelector('[aria-expanded="true"] + div:not([hidden]) fieldset:last-of-type')!;
    expect(editor.textContent).toContain("Student B");
    expect(editor.textContent).not.toContain("Student A");
    await act(async () => editor.querySelector("input")!.click());
    expect(button("Grupa A").disabled).toBe(true);
    await act(async () => { host.querySelector("dialog")!.dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(host.querySelector("dialog[open]")).not.toBeNull();
    expect(onTeamChange).toHaveBeenCalledTimes(1);
    await click("Spremi raspored grupe");
    expect(port.saveGroup).toHaveBeenCalledWith("g2", ["a"], ["s2"]);
    expect(onTeamChange).toHaveBeenLastCalledWith(changed);
    expect(onTeamChange).toHaveBeenCalledTimes(2);
  } finally { act(() => root.unmount()); }
});

it("tells people of the same name apart by their groups wherever one is picked", async () => {
  const view = {
    role: "holder" as const, holderId: "h", assistantIds: ["a1"],
    assistants: [{ id: "a1", name: "Iva Bek" }, { id: "a2", name: "Iva Bek" }, { id: "a3", name: "Iva Bek" }],
    groups: [{ id: "g1", name: "S1", assistantIds: ["a1"] }, { id: "g2", name: "S2", assistantIds: ["a2"] }],
    students: [{ id: "s1", name: "Ana Kos", groupId: "g1" }, { id: "s2", name: "Ana Kos", groupId: null }, { id: "s3", name: "Tin Lov", groupId: null }],
  };
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    await act(async () => root.render(h(TeachingTeamContent, {
      view, port: port as never, save: async () => {}, busy: false, groupId: "g1", setGroupId: () => {},
    })));
    expect([...host.querySelectorAll("option")].map((o) => o.textContent)).toEqual(["Iva Bek (S2)", "Iva Bek (bez grupe)"]);
    const [staff, students] = [...host.querySelectorAll("fieldset")].map((list) => list.textContent);
    expect(staff).toContain("Iva Bek (S1)");
    for (const name of ["Ana Kos (S1)", "Ana Kos (bez grupe)", "Tin Lov"]) expect(students).toContain(name);
    expect(students).not.toContain("Tin Lov (");
  } finally { act(() => root.unmount()); }
});
