// @vitest-environment jsdom
import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ThemeSwitch, type ThemeSwitchProps } from "./ThemeSwitch";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLDivElement;

function mount(props: ThemeSwitchProps = {}) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<ThemeSwitch {...props} />));
  return host;
}

const buttons = () => [...host.querySelectorAll<HTMLButtonElement>("button")];
const pressed = () => buttons().find((b) => b.getAttribute("aria-pressed") === "true");

afterEach(() => {
  vi.restoreAllMocks(); // first: a test may have blocked localStorage, which the clean-up below needs
  act(() => root?.unmount());
  root = null;
  host?.remove();
  document.documentElement.removeAttribute("data-theme");
  window.localStorage.clear();
});

describe("ThemeSwitch (TEMA-1, the frame's Grafit or Svijetli)", () => {
  it("is a group named Okvir with Grafit and Svijetli, and the server draws Grafit", () => {
    const html = renderToStaticMarkup(<ThemeSwitch />);
    expect(html).toContain('aria-label="Okvir"');
    expect(html).toContain("Grafit");
    expect(html).toContain("Svijetli");
    mount();
    expect(buttons().map((b) => b.textContent)).toEqual(["Grafit", "Svijetli"]);
    expect(pressed()?.textContent).toBe("Grafit");
  });

  it("shows the theme the page already carries", () => {
    document.documentElement.setAttribute("data-theme", "light");
    mount();
    expect(pressed()?.textContent).toBe("Svijetli");
  });

  it("sets data-theme on <html> and keeps the choice in ductura.theme", () => {
    mount();
    act(() => buttons()[1]!.click());
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(window.localStorage.getItem("ductura.theme")).toBe("light");
    expect(pressed()?.textContent).toBe("Svijetli");
    act(() => buttons()[0]!.click());
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(window.localStorage.getItem("ductura.theme")).toBe("dark");
  });

  it("follows a change made by another control on the same page", async () => {
    mount();
    await act(async () => {
      document.documentElement.setAttribute("data-theme", "light");
      await Promise.resolve();
    });
    expect(pressed()?.textContent).toBe("Svijetli");
  });

  it("still changes the look when the browser blocks storage", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => { throw new Error("blocked"); });
    mount();
    expect(() => act(() => buttons()[1]!.click())).not.toThrow();
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });

  it("compact keeps only the moon and the sun, each named by its word", () => {
    mount({ compact: true });
    expect(buttons().map((b) => b.textContent)).toEqual(["", ""]);
    expect(buttons().map((b) => b.getAttribute("aria-label"))).toEqual(["Grafit", "Svijetli"]);
    expect(buttons().map((b) => b.getAttribute("title"))).toEqual(["Grafit", "Svijetli"]);
    expect(host.querySelectorAll("svg[aria-hidden='true']")).toHaveLength(2);
  });

  it("takes the words it is given and shows the group's name only when asked", () => {
    mount({ showLabel: true, text: { theme: "Frame", themeDark: "Graphite", themeLight: "Light" } });
    expect(host.querySelector("[role='group']")?.getAttribute("aria-label")).toBe("Frame");
    expect(host.textContent).toBe("FrameGraphiteLight");
  });

  it("has no axe violations in either theme, full or compact", async () => {
    for (const theme of ["dark", "light"]) {
      for (const compact of [false, true]) {
        document.documentElement.setAttribute("data-theme", theme);
        mount({ compact, showLabel: !compact });
        const result = await axe.run(host);
        expect(result.violations.map((v) => v.id)).toEqual([]);
        act(() => root?.unmount());
        root = null;
        host.remove();
      }
    }
  });
});
