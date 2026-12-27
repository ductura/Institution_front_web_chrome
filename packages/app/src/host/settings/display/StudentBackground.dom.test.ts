// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { AppearanceProvider, AppearanceButton } from "./Appearance";
import { darkColor, parseBackground, StudentBackground } from "./StudentBackground";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("accepts only known presets, bounded integers and hex colours", () => {
  expect(parseBackground("broken").id).toBe("black");
  expect(parseBackground('{"id":"other"}').id).toBe("black");
  expect(parseBackground(JSON.stringify({ id: "coal", color: "red", settings: {
    coal: { depth: -1, texture: 2 }, onyx: { depth: 101, texture: 10 }, black: { depth: 0, texture: 100 },
  } }))).toEqual({ id: "coal", color: "#141310", settings: { black: { depth: 0, texture: 100 } } });
  expect(darkColor("#ffffff")).toBe("#282828");
  expect(darkColor("#101012")).toBe("#101012");
});

it("keeps the student's choices apart, restores per-preset tuning and clears the surface when leaving", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const render = (owner?: string) => act(() => root.render(h(AppearanceProvider, {
    children: h("div", {}, h(AppearanceButton, {}), owner ? h(StudentBackground, { key: owner, owner }) : null),
  })));
  const select = () => host.querySelector<HTMLSelectElement>(".studentBackground select")!;
  const choose = (v: string) => act(() => {
    select().value = v;
    select().dispatchEvent(new Event("change", { bubbles: true }));
  });
  const slider = () => host.querySelector<HTMLInputElement>('.studentBackground input[type="range"]')!;
  const background = () => document.documentElement.style.getPropertyValue("--student-background");
  try {
    render("one");
    act(() => host.querySelector<HTMLButtonElement>(".appearanceButton")!.click());
    expect(select().value).toBe("black");
    expect(slider().value).toBe("0");
    choose("onyx");
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(slider(), "76");
      slider().dispatchEvent(new Event("input", { bubbles: true }));
    });
    choose("coal");
    expect(slider().value).toBe("50");
    choose("onyx");
    expect(slider().value).toBe("76");
    render("two");
    expect(select().value).toBe("black");
    render("one");
    expect(slider().value).toBe("76");
    act(() => host.querySelector<HTMLButtonElement>(".reset")!.click());
    expect(select().value).toBe("black");
    expect(background()).toContain("#000000ff");
    render();
    expect(background()).toBe("");
    expect(select()).toBeNull();
  } finally {
    act(() => root.unmount());
    host.remove();
    localStorage.clear();
  }
});
