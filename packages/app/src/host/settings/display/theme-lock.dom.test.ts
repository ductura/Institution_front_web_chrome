// @vitest-environment jsdom
import { ThemeSwitch } from "@ductura/ui";
import { act, createElement as h, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ value: "system", locked: false }));
vi.mock("../personal/use-personal-setting", () => ({ usePersonalSetting: () => ({ ...server }) }));

import { AppearanceButton, AppearanceProvider } from "./Appearance";
import { DisplaySettings } from "./DisplaySettings";
import { ThemeLock } from "./theme-lock";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = "ductura.appearance.v1";
const html = document.documentElement;
let host: HTMLElement;
let root: Root;
const render = async (signedIn: boolean, body?: ReactNode) =>
  act(async () => root.render(h(AppearanceProvider, { children: [signedIn ? h(ThemeLock, { key: "lock" }) : null, h("div", { key: "body" }, body)] })));
const own = () => (JSON.parse(localStorage.getItem(KEY)!) as { theme: string }).theme;
const themes = () => [...host.querySelectorAll<HTMLButtonElement>(".themes button")];

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(KEY, JSON.stringify({ theme: "dark" }));
  Object.assign(server, { value: "system", locked: false });
  // This device is set to light, so the locked "system" theme differs from the person's dark one.
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  html.removeAttribute("data-theme");
  vi.unstubAllGlobals();
});

describe("the institution's lock on the theme", () => {
  it("does not let the server's default replace the person's choice without a lock", async () => {
    await render(true);
    expect(html.dataset.theme).toBe("dark");
  });

  it("shows the locked theme, keeps the person's choice, and gives it back after sign-out", async () => {
    server.locked = true;
    await render(true);
    expect(html.dataset.theme).toBe("light");
    expect(localStorage.getItem("ductura.theme")).toBe("light");
    expect(own()).toBe("dark");
    await render(false);
    expect(html.dataset.theme).toBe("dark");
    expect(localStorage.getItem("ductura.theme")).toBe("dark");
  });

  it("puts the locked theme back when the shell's switch changes it", async () => {
    server.locked = true;
    await render(true);
    await act(async () => {
      html.setAttribute("data-theme", "dark");
      localStorage.setItem("ductura.theme", "dark");
    });
    expect(html.dataset.theme).toBe("light");
    expect(localStorage.getItem("ductura.theme")).toBe("light");
    expect(own()).toBe("dark");
  });

  it("closes the choices in the panel, says why, and a reset leaves the person's theme", async () => {
    server.locked = true;
    localStorage.setItem(KEY, JSON.stringify({ theme: "light", look: "Focus" }));
    await render(true, h(AppearanceButton, {}));
    act(() => host.querySelector<HTMLButtonElement>(".appearanceButton")!.click());
    expect(themes().map((b) => [b.textContent, b.disabled, b.getAttribute("aria-pressed")])).toEqual([
      ["Svijetla", true, "false"], ["Tamna", true, "false"], ["Sistemska", true, "true"],
    ]);
    const note = host.querySelector(".themes")!.getAttribute("aria-describedby")!;
    expect(document.getElementById(note)!.textContent).toContain("Temu određuje Vaša ustanova");
    act(() => host.querySelector<HTMLButtonElement>(".reset")!.click());
    expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject({ look: "Original", theme: "light" });
  });

  it("leaves the choices open without a lock", async () => {
    await render(true, h(AppearanceButton, {}));
    act(() => host.querySelector<HTMLButtonElement>(".appearanceButton")!.click());
    expect(themes().some((b) => b.disabled)).toBe(false);
    act(() => themes()[0]!.click());
    expect([html.dataset.theme, own()]).toEqual(["light", "light"]);
  });

  it("says in the profile that the institution sets the theme, in place of the switch", async () => {
    await render(true, h(DisplaySettings));
    expect(host.querySelector('[role="group"][aria-label="Okvir"]')).not.toBeNull();
    server.locked = true;
    await render(true, h(DisplaySettings));
    expect(host.querySelector('[role="group"][aria-label="Okvir"]')).toBeNull();
    expect(host.textContent).toContain("Temu određuje Vaša ustanova");
  });

  it("closes the shell's switch under a lock, also one mounted later, and opens it after sign-out", async () => {
    const row = (key: string) => h(ThemeSwitch, { key, title: "Promijeni temu" });
    const state = () => [...host.querySelectorAll<HTMLElement>("[data-theme-switch]")]
      .map((s) => [s.title, ...[...s.querySelectorAll("button")].map((b) => b.disabled)]);
    const why = "Temu određuje Vaša ustanova, pa je ovdje ne možete promijeniti.";
    await render(true, [row("menu")]);
    expect(state()).toEqual([["Promijeni temu", false, false]]);
    server.locked = true;
    await render(true, [row("menu")]);
    expect(state()).toEqual([[why, true, true]]);
    await render(true, [row("menu"), row("drawer")]);
    expect(state()).toEqual([[why, true, true], [why, true, true]]);
    await render(false, [row("menu"), row("drawer")]);
    expect(state()).toEqual([["Promijeni temu", false, false], ["Promijeni temu", false, false]]);
  });
});
