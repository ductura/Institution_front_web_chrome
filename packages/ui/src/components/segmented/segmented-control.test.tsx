// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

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
