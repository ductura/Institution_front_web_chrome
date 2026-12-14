// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SegmentedControl } from "./SegmentedControl";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const options = [{ value: "all", label: "Sve" }, { value: "week", label: "Ovaj tjedan" }, { value: "done", label: "Predano" }];

let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

function Switch() {
  const [value, setValue] = useState("all");
  return <SegmentedControl slide label="Prikaz" value={value} onChange={setValue} options={options} />;
}

describe("SegmentedControl slide (K1)", () => {
  it("draws no pad without slide, so the editor's switch stays as it was", () => {
    const html = renderToStaticMarkup(<SegmentedControl label="Prikaz" value="all" options={options} />);
    expect(html).not.toContain("aria-hidden");
    expect(html).not.toContain("data-slide");
  });

  it("puts one hidden pad under the buttons and moves it with the pressed choice", () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root?.render(<Switch />));
    const group = host.querySelector<HTMLElement>('[role="group"]');
    const pads = host.querySelectorAll('[aria-hidden="true"]');
    expect(pads).toHaveLength(1);
    expect(group?.hasAttribute("data-slide")).toBe(true);
    expect(group?.style.getPropertyValue("--pad-w")).toMatch(/px$/);

    const week = [...host.querySelectorAll("button")].find((b) => b.textContent === "Ovaj tjedan");
    act(() => week?.click());
    expect(week?.getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelectorAll('button[aria-pressed="true"]')).toHaveLength(1);
    expect(group?.style.getPropertyValue("--pad-x")).toMatch(/px$/);
  });
});

it("tracks shifting labels without rewriting a stationary pad", () => {
  let resize = () => {};
  const observe = vi.fn();
  vi.stubGlobal("ResizeObserver", class {
    constructor(fn: () => void) { resize = fn; }
    observe = observe;
    disconnect() {}
  });
  try {
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root?.render(<SegmentedControl slide label="Prikaz" value="week" options={options} />));
    const group = host.querySelector<HTMLElement>('[role="group"]')!;
    const buttons = host.querySelectorAll("button");
    expect(observe).toHaveBeenCalledWith(buttons[0]);
    const changes = new MutationObserver(() => {});
    changes.observe(group, { attributes: true });
    resize();
    expect(changes.takeRecords()).toHaveLength(0);
    Object.defineProperty(buttons[1], "offsetLeft", { value: 83 });
    resize();
    expect(group.style.getPropertyValue("--pad-x")).toBe("83px");
    changes.disconnect();
  } finally {
    vi.unstubAllGlobals();
  }
});
