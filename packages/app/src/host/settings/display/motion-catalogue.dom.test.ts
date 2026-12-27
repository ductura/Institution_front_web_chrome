// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { groups, parts, parseMotion, play } from "./motion-catalogue";
import { useMotion } from "./MotionPicker";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("offers 100 different animations and accepts only valid indices", () => {
  const effects = parts.flatMap(part => groups[part].effects.map(([, ...pose]) =>
    JSON.stringify([groups[part].duration, groups[part].enter, pose])));
  expect(effects).toHaveLength(100);
  expect(new Set(effects).size).toBe(100);
  expect(parseMotion({ page: 0, dialog: -1, loading: 8, press: "3", tabs: 2, other: 1 })).toEqual({ page: 0, tabs: 2 });
});

it("applies click feedback to the page only and respects reduced motion and cleanup", () => {
  const host = document.createElement("div");
  host.setAttribute("data-shell", "");
  document.body.append(host);
  const root = createRoot(host);
  const settings = { press: 2 };
  function Fixture() {
    useMotion(settings, "/tasks");
    return h("main", { "data-page": "true" }, h("button"));
  }
  const rail = document.createElement("button");
  const animate = vi.fn(() => ({ cancel: vi.fn() }));
  const html = document.documentElement;
  const previous = html.dataset.animation;
  try {
    act(() => root.render(h(Fixture)));
    host.append(rail);
    const button = host.querySelector<HTMLButtonElement>("main button")!;
    Object.assign(button, { animate });
    Object.assign(rail, { animate });
    rail.click();
    expect(animate).not.toHaveBeenCalled();
    button.click();
    expect(animate).toHaveBeenCalledTimes(1);
    html.dataset.animation = "less";
    play(button, "press", 1);
    html.dataset.animation = "off";
    button.click();
    expect(animate).toHaveBeenCalledTimes(1);
    delete html.dataset.animation;
    act(() => root.render(null));
    host.append(button);
    button.click();
    expect(animate).toHaveBeenCalledTimes(1);
  } finally {
    act(() => root.unmount());
    if (previous) html.dataset.animation = previous;
    else delete html.dataset.animation;
    host.remove();
  }
});
