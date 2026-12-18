// @vitest-environment jsdom
// DIZ-POKRET-PRIBADACA: the pin mark flies to its row only when the row is visible and motion is allowed.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cancelPinFlight, flyPin } from "./pin-flight";

const HREF = "/student/radni-prostor/z1";

function box(left: number, top: number, size: number): DOMRect {
  return { left, top, width: size, height: size, right: left + size, bottom: top + size, x: left, y: top, toJSON: () => ({}) } as DOMRect;
}

function fakeAnimation() {
  return { cancel: vi.fn(), finished: new Promise<never>(() => {}) };
}

let animate: ReturnType<typeof vi.fn>;
let reducedMotion = false;

function setup(rowSize: number): { button: HTMLButtonElement; row: HTMLElement } {
  const button = document.createElement("button");
  button.innerHTML = '<svg width="18" height="18"></svg>';
  button.querySelector("svg")!.getBoundingClientRect = () => box(600, 400, 18);
  const row = document.createElement("div");
  row.dataset.pinHref = `/aplikacija${HREF}`;
  row.innerHTML = '<a><span data-tone="a">SK</span></a>';
  row.getBoundingClientRect = () => box(5, 300, rowSize);
  row.querySelector<HTMLElement>("[data-tone]")!.getBoundingClientRect = () => box(16, 304, rowSize === 0 ? 0 : 27);
  document.body.append(button, row);
  return { button, row };
}

function copies(): Element[] {
  return [...document.body.children].filter((child) => child.getAttribute("aria-hidden") === "true");
}

beforeEach(() => {
  reducedMotion = false;
  animate = vi.fn(() => fakeAnimation());
  Element.prototype.animate = animate as unknown as Element["animate"];
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: reducedMotion && query.includes("reduce") }));
  vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => { run(0); return 1; });
  vi.stubGlobal("cancelAnimationFrame", () => {});
});

afterEach(() => {
  cancelPinFlight();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  delete (Element.prototype as { animate?: unknown }).animate;
});

describe("flyPin", () => {
  it("flies a copy of the mark to the visible row and then emphasises the row", () => {
    const { button, row } = setup(40);
    flyPin(button, HREF);
    expect(copies()).toHaveLength(1);
    expect(animate).toHaveBeenCalledTimes(2);
    const [frames, options] = animate.mock.calls[0] as [Keyframe[], KeyframeAnimationOptions];
    expect(options.duration).toBe(280);
    expect(frames[0]!.transform).toBe("translate(0.0px, 0.0px) scale(1.000)");
    expect(animate.mock.instances[1]).toBe(row);
  });

  it("only changes the pin state when the row is not visible (phone menu closed)", () => {
    const { button } = setup(0);
    flyPin(button, HREF);
    expect(copies()).toHaveLength(0);
    expect(animate).not.toHaveBeenCalled();
  });

  it("does not fly under reduced motion", () => {
    reducedMotion = true;
    const { button } = setup(40);
    flyPin(button, HREF);
    expect(copies()).toHaveLength(0);
    expect(animate).not.toHaveBeenCalled();
  });

  it("a quick second click cancels the flight and leaves no copy behind", () => {
    const { button } = setup(40);
    flyPin(button, HREF);
    const flight = animate.mock.results[0]!.value as ReturnType<typeof fakeAnimation>;
    cancelPinFlight();
    expect(copies()).toHaveLength(0);
    expect(flight.cancel).toHaveBeenCalled();
  });
});
