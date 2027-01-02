// @vitest-environment jsdom
// ED-POB-54: any two versions can be compared, and the student writes a note on a version they named.
import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { fakeTimeMachinePort } from "../../student/time-machine/fake-port";
import { VersionNoteField, VersionPair, type VersionNotesPort } from "./VersionExtras";
import { workHistoryHr as t } from "./messages.hr";
import type { HistoryRow } from "./work-history";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const rows: HistoryRow[] = [
  { kind: "checkpoint", revision: 9, name: "Prije zaključka", day: "3. 5." },
  { kind: "checkpoint", revision: 4, name: "Nacrt", day: "1. 5." },
];
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
async function mount(element: ReturnType<typeof createElement>) {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  await act(async () => root.render(element));
  await settle();
  return { el, done: () => act(async () => root.unmount()) };
}
function type(target: HTMLSelectElement | HTMLTextAreaElement, value: string, event: "change" | "input") {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(target), "value")!.set!.call(target, value);
  target.dispatchEvent(new Event(event, { bubbles: true }));
}

it("reads the two chosen versions and tells the difference from the earlier to the later", async () => {
  const port = fakeTimeMachinePort([
    { kind: "checkpoint", revision: 9, savedMinute: "2026-05-03T10:00Z" },
    { kind: "checkpoint", revision: 4, savedMinute: "2026-05-01T10:00Z" },
  ] as never);
  const version = vi.fn(port.version);
  const view = await mount(createElement(VersionPair, { row: rows[0]!, rows, documentId: "dok-1", version, format: undefined, children: (tool: ReactNode) => createElement("div", null, tool, "otvorena verzija") }));
  expect(view.el.textContent).toContain("otvorena verzija");
  expect(view.el.querySelector("select")).toBeNull();
  await act(async () => view.el.querySelector<HTMLButtonElement>("[data-version-pair-open]")!.click());
  await act(async () => type(view.el.querySelector("select")!, "4", "change"));
  await settle();
  expect(version.mock.calls.map((call) => call[1])).toEqual([4, 9]);
  expect(view.el.textContent).not.toContain("otvorena verzija");
  expect(view.el.innerHTML).toContain(t.comparePairTitle("Nacrt", "Prije zaključka"));
  await act(async () => type(view.el.querySelector("select")!, "", "change"));
  expect(view.el.textContent).toContain("otvorena verzija");
  await view.done();
});

it("saves the note, and an emptied one removes it", async () => {
  const put = vi.fn(async (_id: string, _revision: number, note: string | null) => ({ kind: "saved" as const, note }));
  const port: VersionNotesPort = { read: async () => ({ kind: "ready", notes: new Map([[9, "stara"]]) }), put };
  const view = await mount(createElement(VersionNoteField, { documentId: "dok-1", revision: 9, port }));
  const area = view.el.querySelector("textarea")!;
  const button = view.el.querySelector("button")!;
  expect(area.value).toBe("stara");
  expect(button.disabled).toBe(true);
  await act(async () => type(area, "  ", "input"));
  await act(async () => button.click());
  await settle();
  expect(put).toHaveBeenCalledWith("dok-1", 9, null);
  expect(view.el.textContent).toContain(t.noteSaved);
  await view.done();
});

it("keeps what was typed while the note was being saved", async () => {
  let answer = () => {};
  const put: VersionNotesPort["put"] = (_id, _revision, note) => new Promise((resolve) => { answer = () => resolve({ kind: "saved", note }); });
  const port: VersionNotesPort = { read: async () => ({ kind: "ready", notes: new Map() }), put };
  const view = await mount(createElement(VersionNoteField, { documentId: "dok-1", revision: 9, port }));
  const area = view.el.querySelector("textarea")!;
  const button = view.el.querySelector("button")!;
  await act(async () => type(area, "Prvi dio.", "input"));
  await act(async () => button.click());
  await act(async () => type(area, "Prvi dio. Drugi dio.", "input"));
  await act(async () => answer());
  await settle();
  expect(area.value).toBe("Prvi dio. Drugi dio.");
  expect(button.disabled).toBe(false);
  expect(view.el.textContent).not.toContain(t.noteSaved);
  await view.done();
});
