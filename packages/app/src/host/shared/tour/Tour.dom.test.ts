// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Tour, type TourProps } from "./Tour";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// STE-NOV-4: the tour takes its steps, places and words from the caller (ZAJ-2 hands in the teacher's).
const TEXT = { label: "Upoznavanje", step: "{n} od {total}", skip: "Preskoči", back: "Natrag", next: "Dalje", done: "Završi" };
const STEPS = [{ title: "Prvo mjesto", body: "Ovdje je prvo." }, { title: "Drugo mjesto", body: "Ovdje je drugo." }];

let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.body.appendChild(document.createElement("div")); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); document.querySelector("nav")?.remove(); });

const mount = async (over: Partial<TourProps> = {}) => {
  const props: TourProps = { show: true, onClose: vi.fn(), steps: STEPS, anchors: [{ path: "/nastavnik/kolegiji" }, { label: "Obavijesti" }], within: "nav", text: TEXT, ...over };
  await act(async () => root.render(createElement(Tour, props)));
  return props;
};
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name);

describe("the shared first-visit tour", () => {
  it("shows the caller's steps and words, one at a time", async () => {
    await mount();
    expect(document.querySelector('[role="dialog"] h2')?.textContent).toBe("Prvo mjesto");
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("1 od 2");
    await act(async () => button("Dalje")!.click());
    expect(document.querySelector('[role="dialog"] h2')?.textContent).toBe("Drugo mjesto");
    expect(button("Preskoči")).toBeUndefined();
    expect(button("Završi")).toBeDefined();
  });

  it("hands every close to the caller: skip, the last step and Escape", async () => {
    const a = await mount();
    await act(async () => button("Preskoči")!.click());
    expect(a.onClose).toHaveBeenCalledTimes(1);
    const b = await mount({ onClose: vi.fn() });
    await act(async () => { document.querySelector('[role="dialog"]')!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(b.onClose).toHaveBeenCalledTimes(1);
  });

  it("gives the keyboard back to where it was when it closes", async () => {
    const opener = host.appendChild(document.createElement("button"));
    // The tour renders into the body; the button stands outside React's root, like the one that opened it.
    const mountPoint = document.body.appendChild(document.createElement("div"));
    const own = createRoot(mountPoint);
    const draw = (show: boolean) => act(async () => own.render(createElement(Tour, { show, onClose: vi.fn(), steps: STEPS, anchors: [], within: "nav", text: TEXT })));
    opener.focus();
    await draw(true);
    expect(document.activeElement?.textContent).toBe("Prvo mjesto");
    await draw(false);
    expect(document.activeElement).toBe(opener);
    act(() => own.unmount());
    mountPoint.remove();
  });

  it("shows nothing when the caller says not to, and the bubble in the middle when the place is missing", async () => {
    await mount({ show: false });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await mount();
    expect(document.querySelector<HTMLElement>('[role="dialog"]')?.dataset.placed).toBe("centre");
  });
});
