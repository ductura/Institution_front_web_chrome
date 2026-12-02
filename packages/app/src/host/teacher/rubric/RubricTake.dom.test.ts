// @vitest-environment jsdom
// "Take over" must not hand criteria to the form after the section is gone. Every name and text is invented.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { rubricTakeHr as take } from "./messages.hr";
import type { Call } from "./port";
import { RubricTake } from "./RubricTake";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const COURSES = { courses: [{ id: "c1", name: "Izmišljeni kolegij", academicYear: "2026/2027", aiPolicy: "prohibited", assignments: [{ id: "b2", title: "Drugi zadatak" }] }] };
const levels = [1, 2, 3].map((n) => ({ label: `R ${n}`, descriptor: "" }));
const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label)!;

describe("RubricTake unmount", () => {
  it("does not call onTake when the answer arrives after unmount, and reports not busy", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const client = vi.fn(async (id: string) => {
      if (id === "teacher.courses.get") return ok(COURSES);
      await gate;
      return ok({ version: 1, criteria: [{ id: "k", title: "Tema", levels }] });
    });
    const onTake = vi.fn();
    const onBusyChange = vi.fn();
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => { root.render(h(RubricTake, { call: () => client as unknown as Call, onTake, onBusyChange })); });
    await act(async () => { button(take.action).click(); });
    const select = document.querySelector("select")!;
    await act(async () => { select.value = "b2"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await act(async () => { button(take.take).click(); });
    expect(onBusyChange).toHaveBeenLastCalledWith(true);
    act(() => root.unmount());
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
    await act(async () => { release(); await gate; });
    expect(onTake).not.toHaveBeenCalled();
    document.body.innerHTML = "";
  });
});
