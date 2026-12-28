// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { AppearanceProvider, AppearanceButton } from "./Appearance";
import { defaultPalette, parsePalette } from "./PagePalette";
import { StudentBackground } from "./StudentBackground";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("accepts known tones, hex accents and bounded integer surface tints", () => {
  expect(parsePalette({id:"#01acb0",tint:5})).toEqual({id:"#01acb0",tint:5});
  expect(parsePalette({id:"tone-11-29",tint:20}).id).toBe("tone-11-29");
  expect(parsePalette({id:"tone-12-30",tint:20})).toEqual(defaultPalette);
  expect(parsePalette(null)).toEqual(defaultPalette);
  expect(parsePalette({ id: "red", tint: 80 })).toEqual(defaultPalette);
  expect(parsePalette({ id: "blue", tint: 101 })).toEqual({ id: "blue", tint: 0 });
  expect(parsePalette({ id: "blue", tint: 60 })).toEqual({ id: "blue", tint: 60 });
});

it("keeps the active palette with its theme and owner and clears it when leaving", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const html = document.documentElement;
  const previous = html.dataset.theme;
  const render = (owner: string) => act(() => root.render(h(AppearanceProvider, {
    children: h("div", {}, h(AppearanceButton, {}), h(StudentBackground, { owner })),
  })));
  const click = (query: string) => act(() => host.querySelector<HTMLButtonElement>(query)!.click());
  try {
    render("student.one");
    click(".appearanceButton");
    expect(host.querySelectorAll(".tones button")).toHaveLength(30);
    click(".tones button:nth-child(3)");
    expect(html.dataset.pagePalette).toBe("blue");
    await act(async () => click(".themes button:first-child"));
    expect(html.dataset.pagePalette).toBeUndefined();
    click(".tones button:nth-child(4)");
    expect(html.dataset.pagePalette).toBe("green");
    for (const owner of ["teacher.one", "admin.one", "operator.one"]) {
      render(owner);
      expect(html.dataset.pagePalette).toBeUndefined();
      click(".tones button:nth-child(2)");
      expect(html.dataset.pagePalette).toBe("silver");
    }
    render("student.one");
    expect(html.dataset.pagePalette).toBe("green");
    await act(async () => click(".themes button:nth-child(2)"));
    expect(html.dataset.pagePalette).toBe("blue");
    click(".restorePalette");
    expect(html.dataset.pagePalette).toBeUndefined();
    click(".tones button:nth-child(5)");
    click(".reset");
    expect(html.dataset.pagePalette).toBeUndefined();
  } finally {
    act(() => root.unmount());
    host.remove();
    localStorage.clear();
    if (previous) html.dataset.theme = previous;
    else delete html.dataset.theme;
  }
  expect(html.style.getPropertyValue("--page-accent")).toBe("");
});
