// @vitest-environment jsdom
import { createElement } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { messagesHr } from "../../../../../../src/lib/i18n/messages.hr";

import { SiteHeader } from "./SiteHeader";

// DIZ-JAVNA-DORADE A: the narrow header's menu and the marking of the section being read.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const t = messagesHr.landing.header;
let host: HTMLElement;
let root: Root;

/** Places a section with a given top edge, as the browser would report it. */
function section(id: string, top: number) {
  const el = document.createElement("section");
  el.id = id;
  el.getBoundingClientRect = () => ({ top }) as DOMRect;
  document.body.append(el);
  return el;
}

const render = () => act(async () => root.render(createElement(SiteHeader)));
const trigger = () => host.querySelector<HTMLButtonElement>("button[aria-controls]")!;
const menu = () => host.querySelector<HTMLElement>("#izbornik-naslovnice")!;

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    cb(0);
    return 1;
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("the menu of the narrow header", () => {
  it("starts closed and opens from its button", async () => {
    await render();
    expect(menu().hidden).toBe(true);
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(trigger().getAttribute("aria-label")).toBe(t.menuOpen);
    await act(async () => trigger().click());
    expect(menu().hidden).toBe(false);
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(trigger().getAttribute("aria-label")).toBe(t.menuClose);
  });

  it("offers direct links to the example and the questions, besides the sections and the app", async () => {
    await render();
    const links = [...menu().querySelectorAll("a")].map((a) => [a.getAttribute("href"), a.textContent]);
    expect(links).toEqual([
      ["#prikaz", t.tryEditor],
      ["#kako", t.howItWorks],
      ["#nastavnik", t.forTeachers],
      ["#privatnost", t.privacy],
      ["#ustanove", t.forInstitutions],
      ["#pitanja", t.questions],
      ["/preuzimanja", t.app],
    ]);
  });

  it("keeps sign-in in the bar outside the menu, at every width", async () => {
    await render();
    expect(host.querySelectorAll('a[href="/aplikacija/prijava"]')).toHaveLength(1);
    expect(menu().querySelector('a[href="/aplikacija/prijava"]')).toBeNull();
    expect(host.querySelector('a[href="/ulaz"]')).toBeNull();
  });

  it("Escape closes it and returns focus to its button", async () => {
    await render();
    await act(async () => trigger().click());
    const link = menu().querySelector<HTMLAnchorElement>("a")!;
    link.focus();
    expect(document.activeElement).toBe(link);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(menu().hidden).toBe(true);
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger());
  });

  it("closes after a link is chosen and when a press lands outside", async () => {
    await render();
    await act(async () => trigger().click());
    await act(async () => menu().querySelector<HTMLAnchorElement>('a[href="#pitanja"]')!.click());
    expect(menu().hidden).toBe(true);
    await act(async () => trigger().click());
    await act(async () => {
      document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    expect(menu().hidden).toBe(true);
  });
});

describe("the section being read", () => {
  it("marks no section while the opening is on screen", async () => {
    section("kako", 700);
    await render();
    expect(host.querySelectorAll("[aria-current]")).toHaveLength(0);
  });

  it("marks the last section that has reached the top, in the bar and in the menu", async () => {
    section("prikaz", -900);
    section("kako", -300);
    section("nastavnik", 120);
    section("privatnost", 900);
    await render();
    const current = [...host.querySelectorAll("[aria-current]")];
    expect(current.map((a) => a.getAttribute("href"))).toEqual(["#nastavnik", "#nastavnik"]);
    expect(current.every((a) => a.getAttribute("aria-current") === "location")).toBe(true);
  });

  it("follows the page as it scrolls and marks the questions in the menu", async () => {
    const kako = section("kako", 100);
    const pitanja = section("pitanja", 800);
    await render();
    expect(host.querySelector('[aria-current][href="#kako"]')).not.toBeNull();
    kako.getBoundingClientRect = () => ({ top: -2000 }) as DOMRect;
    pitanja.getBoundingClientRect = () => ({ top: 60 }) as DOMRect;
    await act(async () => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(host.querySelector('[aria-current][href="#kako"]')).toBeNull();
    expect(host.querySelector('[aria-current][href="#pitanja"]')).not.toBeNull();
  });
});
