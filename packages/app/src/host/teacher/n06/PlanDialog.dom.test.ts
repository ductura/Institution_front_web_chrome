// @vitest-environment jsdom
// ED-PARITET-NASTAVNIK: the teacher's private draft, before any server publication.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import type { PlacedThread } from "@/components/teacher/TeacherComments";
import { oglStyles } from "@/components/editor/ogl-dialog/parts";
import { PlanDialog } from "./ReviewDialogs";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

function comment(number: number, body: string): PlacedThread {
  return { range: null, pending: false, thread: {
    id: "t" + number, number, revision: 1, state: "open", anchor: null,
    comments: [{ id: "c" + number, role: "teacher", body, isOwn: true,
      createdWindow: "2026-11-20T10:00:00Z", deletedWindow: null }],
  } };
}

let root: Root;
afterEach(() => { act(() => root.unmount()); document.body.replaceChildren(); });

function mount(chosen: PlacedThread[], remaining: PlacedThread[] = []) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const actions = { close: vi.fn(), toggle: vi.fn(), follow: vi.fn(), facts: vi.fn(), prepare: vi.fn() };
  act(() => root.render(h(PlanDialog, { chosen, remaining, visible: true, submitted: true, ...actions })));
  return actions;
}

const dialog = () => document.querySelector<HTMLDialogElement>("dialog[open]")!;
const button = (label: string) => [...dialog().querySelectorAll("button")].find((b) =>
  (b.getAttribute("aria-label") ?? b.textContent?.trim()) === label)!;
const instruction = (n: number) => dialog().querySelector<HTMLTextAreaElement>(`textarea[aria-label="Uputa ${n}"]`)!;
const deadline = () => dialog().querySelector<HTMLInputElement>('input[type="date"]')!;
function fill(field: HTMLTextAreaElement | HTMLInputElement, value: string) {
  // Use the native setter so React observes an edit, just as it does for a browser input event.
  const proto = field instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(field, value);
  act(() => { field.dispatchEvent(new Event("input", { bubbles: true })); });
}

it("keeps the sample's empty state and adds the source comment by its number", () => {
  const { toggle } = mount([], [comment(7, "Navedi izvor")]);
  expect(dialog().closest("[data-editor-look]")).not.toBeNull();
  expect(dialog().querySelector(`.${oglStyles.scope}`)).not.toBeNull();
  expect(dialog().querySelector(`.${oglStyles.empty}`)).not.toBeNull();
  expect(button("Pregled za studenta").disabled).toBe(true);
  expect(button("Pripremi zahtjev").disabled).toBe(true);
  const summary = dialog().querySelector("details > summary")!;
  expect(summary.textContent).toContain("Dodaj iz razgovora");
  act(() => { summary.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
  const entry = dialog().querySelector<HTMLButtonElement>("details[open] button")!;
  expect(entry.textContent).toContain("Navedi izvor");
  act(() => entry.click());
  expect(toggle).toHaveBeenCalledWith(7);
});

it("keeps edits on the right comments across reordering and preview, and prepares only on request", () => {
  const first = comment(7, "Navedi izvor");
  const { prepare, close } = mount([first, comment(9, "Objasni uzorak")]);
  expect(dialog().textContent).toContain("Plan dorade");
  expect(instruction(1).value).toBe("Navedi izvor");
  expect(deadline().labels?.[0]?.textContent).toContain("Rok za doradu");
  fill(instruction(1), "   ");
  expect(button("Pregled za studenta").disabled).toBe(true);
  expect(button("Pripremi zahtjev").disabled).toBe(true);
  fill(instruction(1), "Dopuni izvor");
  fill(deadline(), "2027-01-21");
  act(() => button("Pomakni stavku dolje").click());
  expect(instruction(1).value).toBe("Objasni uzorak");
  expect(instruction(2).value).toBe("Dopuni izvor");
  act(() => button("Pregled za studenta").click());
  expect(dialog().textContent).toContain("Pregled za studenta");
  expect(dialog().textContent).toContain("Dopuni izvor");
  expect(dialog().querySelector("textarea")).toBeNull();
  expect(prepare).not.toHaveBeenCalled();
  act(() => button("Uredi").click());
  expect(deadline().value).toBe("2027-01-21");
  expect(instruction(2).value).toBe("Dopuni izvor");
  expect(first.thread.comments[0]?.body).toBe("Navedi izvor");
  act(() => button("Pripremi zahtjev").click());
  expect(prepare).toHaveBeenCalledTimes(1);
  expect(prepare).toHaveBeenCalledWith({ instruction: "1. Objasni uzorak\n\n2. Dopuni izvor", due: "2027-01-21" });
  expect(close).toHaveBeenCalledTimes(1);
});
