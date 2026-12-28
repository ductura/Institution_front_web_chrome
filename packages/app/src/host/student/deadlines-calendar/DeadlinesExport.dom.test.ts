// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { byMonth, DeadlinesExport } from "./DeadlinesExport";
import { homeText as t } from "../home/messages.hr";
import type { TaskRow } from "../home/model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const task: TaskRow = {
  id: "a1", title: "Probni esej", course: "Ogledni kolegij", kind: "zadatak",
  dueAt: "2099-12-15T22:59:00Z", extended: false,
  originalDueAt: "2099-12-15T22:59:00Z", typeLabel: "Esej", practice: false,
};

it("announces a failed download and retries from the same focused control", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const save = vi.fn((_text: string) => {}).mockImplementationOnce(() => { throw new Error("blocked"); });
  try {
    act(() => root.render(h(DeadlinesExport, { rows: [task], save })));
    const button = host.querySelector("button")!;
    button.focus();
    act(() => button.click());
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.icsFailed);
    expect(button.textContent).toBe(t.retry);
    expect(document.activeElement).toBe(button);
    act(() => button.click());
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]?.[0]).toContain("BEGIN:VCALENDAR");
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.querySelector('[role="status"]')?.textContent).toBe(t.icsDone.replace("{n}", "1"));
    expect(button.textContent).toBe(t.icsButton);
    expect(document.activeElement).toBe(button);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

it("does not describe an invalid deadline as an already submitted task", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const save = vi.fn();
  try {
    act(() => root.render(h(DeadlinesExport, { rows: [{ ...task, dueAt: "" }], save })));
    expect(host.textContent).not.toContain(t.icsAllSubmitted);
    expect(host.textContent).toContain(t.icsNone);
    const button = host.querySelector("button")!;
    expect(button.getAttribute("aria-disabled")).toBe("true");
    act(() => button.click());
    expect(save).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
  }
});

it("leaves out the courses the student unticks (STE-KAL-1)", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const save = vi.fn();
  const other: TaskRow = { ...task, id: "b2", title: "Drugi zadatak", course: "Drugi kolegij" };
  try {
    act(() => root.render(h(DeadlinesExport, { rows: [task, other], save })));
    const boxes = [...host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    expect(boxes.map(box => box.checked)).toEqual([true, true]);
    const sheet = () => host.querySelector("section")!.textContent;
    expect(sheet()).toContain("Drugi zadatak");
    act(() => boxes[1]!.click());
    // The sheet shows what the file will hold.
    expect(sheet()).toContain("Probni esej");
    expect(sheet()).not.toContain("Drugi zadatak");
    act(() => host.querySelector("button")!.click());
    expect(save.mock.calls[0]![0]).toContain("Ogledni kolegij");
    expect(save.mock.calls[0]![0]).not.toContain("Drugi kolegij");
    act(() => boxes[0]!.click());
    expect(host.textContent).toContain(t.icsNoCourse);
    act(() => host.querySelector("button")!.click());
    expect(save).toHaveBeenCalledTimes(1);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

it("groups the deadlines by Zagreb month, nearest first", () => {
  const at = (id: string, dueAt: string): TaskRow => ({ ...task, id, dueAt });
  // 31 December 23:30 UTC is already January in Zagreb.
  const months = byMonth([at("c", "2099-12-31T23:30:00Z"), at("a", "2099-12-01T10:00:00Z"), at("b", "2099-12-15T10:00:00Z")]);
  expect(months.map(month => [month.title, month.rows.map(row => row.id)])).toEqual([["Prosinac 2099.", ["a", "b"]], ["Siječanj 2100.", ["c"]]]);
});
