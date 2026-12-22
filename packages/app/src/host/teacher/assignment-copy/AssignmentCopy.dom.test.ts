// @vitest-environment jsdom
import { act, createElement, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";
import { AssignmentCopy } from "./AssignmentCopy";
import { copyAssignment, readCopyCourses } from "./client";
import { assignmentCopyMessages as t } from "./messages.hr";

vi.mock("./client", () => ({ readCopyCourses: vi.fn(), copyAssignment: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
HTMLDialogElement.prototype.close ??= function () { this.open = false; };

const current: ComponentProps<typeof AssignmentCopy>["current"] = {
  assignmentId: "a1", courseId: "c1", title: "Lokalni mediji", versionNo: 2, instructions: "Usporedite dva izvora.",
  opensAt: "2026-10-01T10:00:00Z", dueAt: "2026-12-19T10:00:00Z", workType: "essay",
  aiPolicy: "encouraged", aiPurposes: ["translation"], evidenceProfile: "basic", wordMin: 400, wordMax: 800, importAllowed: false,
};
beforeEach(() => {
  vi.mocked(copyAssignment).mockReset();
  vi.mocked(readCopyCourses).mockResolvedValue({ kind: "ready", courses: [
    { id: "c2", name: "Metode", academicYear: "2026/2027", aiPolicy: "encouraged", assignments: [] },
  ] });
});

it("keeps instructions available and retries the same copy before linking to the confirmed task", async () => {
  vi.mocked(copyAssignment).mockResolvedValueOnce({ kind: "unconfirmed" }).mockResolvedValueOnce({ kind: "copied", id: "a2" });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const button = (label: string) => Array.from(host.querySelectorAll("button")).find((element) => element.textContent === label)!;
  try {
    await act(async () => root.render(createElement(AssignmentCopy, { current, href: (path) => path, startOpen: true })));
    expect(host.querySelector("dialog")?.textContent).toContain(t.version + " 2");
    expect(host.querySelector("details")?.textContent).toContain(current.instructions);
    expect(button(t.confirm).disabled).toBe(true);
    const select = host.querySelector("select")!;
    act(() => { select.value = "c2"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await act(async () => button(t.confirm).click());
    expect(select.disabled).toBe(true);
    expect(host.querySelector("dialog a")).toBeNull();
    await act(async () => button(t.retry).click());
    expect(vi.mocked(copyAssignment).mock.calls[1]).toEqual(vi.mocked(copyAssignment).mock.calls[0]);
    expect(host.querySelector("dialog a")?.getAttribute("href")).toBe("/nastavnik/zadatak/a2/uredi");
    expect(host.querySelector("dialog")?.textContent).toContain("Metode, 2026/2027");
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

it.each([
  { name: "the first attempt", before: [] },
  { name: "a retry of an unknown outcome", before: [{ kind: "unconfirmed" as const }] },
])("unlocks the choice after a conflict on $name and sends the next copy under a new key", async ({ before }) => {
  for (const result of [...before, { kind: "conflict" as const }]) vi.mocked(copyAssignment).mockResolvedValueOnce(result);
  vi.mocked(copyAssignment).mockResolvedValueOnce({ kind: "copied", id: "a2" });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const confirm = () => Array.from(host.querySelectorAll("button"))
    .find((element) => element.textContent === t.confirm || element.textContent === t.retry)!;
  try {
    await act(async () => root.render(createElement(AssignmentCopy, { current, href: (path) => path, startOpen: true })));
    const select = host.querySelector("select")!;
    act(() => { select.value = "c2"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    for (let sent = 0; sent <= before.length; sent += 1) await act(async () => confirm().click());
    expect(host.querySelector("dialog")?.textContent).toContain(t.errors.conflict);
    expect(select.disabled).toBe(false);
    expect(confirm().disabled).toBe(false);
    await act(async () => confirm().click());
    const keys = vi.mocked(copyAssignment).mock.calls.map(([, , key]) => key);
    expect(keys).toHaveLength(before.length + 2);
    expect(new Set(keys).size).toBe(2);
    expect(keys.at(-1)).not.toBe(keys[0]);
    expect(host.querySelector("dialog a")?.getAttribute("href")).toBe("/nastavnik/zadatak/a2/uredi");
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

it("repeats the same copy after the page is left and opened again, so a lost answer never makes two", async () => {
  vi.mocked(copyAssignment).mockResolvedValueOnce({ kind: "unconfirmed" }).mockResolvedValueOnce({ kind: "copied", id: "a2" });
  for (let visit = 0; visit < 2; visit += 1) {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(createElement(AssignmentCopy, { current, href: (path) => path, startOpen: true })));
    const select = host.querySelector("select")!;
    act(() => { select.value = "c2"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await act(async () => Array.from(host.querySelectorAll("button")).find((element) => element.textContent === t.confirm)!.click());
    act(() => root.unmount());
    host.remove();
  }
  const [first, second] = vi.mocked(copyAssignment).mock.calls;
  expect(second![2]).toBe(first![2]);
});
