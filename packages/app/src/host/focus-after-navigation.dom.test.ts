// @vitest-environment jsdom
// A11Y-FOKUS-NAKON-NAVIGACIJE: after a screen opens, the focus moves to its main heading (or to main), not left on body.
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { focusAfterNavigation, useFocusAfterNavigation } from "./focus-after-navigation";
import styles from "./Host.module.css";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const wait = (ms: number) => act(async () => { await new Promise((done) => setTimeout(done, ms)); });
let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

function page(html: string): void {
  document.body.innerHTML = `<nav><a id="link" href="#x">Link</a></nav><main id="sadrzaj" tabindex="-1">${html}</main>`;
}

describe("focusAfterNavigation", () => {
  it("limits the arrival cue to the destination heading until blur or route cancellation", () => {
    page("<h1>Naslov</h1>");
    const title = document.querySelector("h1")!;
    const cancel = focusAfterNavigation();
    expect(title.classList.contains(styles.arrival!)).toBe(true);
    expect(title.parentElement!.classList.contains(styles.arrival!)).toBe(false);
    title.blur();
    title.focus();
    expect(title.classList.contains(styles.arrival!)).toBe(false);
    cancel();
    const leave = focusAfterNavigation();
    leave();
    expect(title.classList.contains(styles.arrival!)).toBe(false);
  });

  it("keeps the teaching desk's own header transition", () => {
    page('<div data-teaching="assignment"><h1>Novi zadatak</h1></div>');
    focusAfterNavigation();
    expect(document.activeElement?.tagName).toBe("H1");
    expect(document.activeElement?.classList.contains(styles.arrival!)).toBe(false);
  });

  it("moves the focus from body to the main heading", () => {
    page("<h1>Naslov</h1><button>Gumb</button>");
    focusAfterNavigation();
    expect(document.activeElement?.tagName).toBe("H1");
  });

  it("moves it off the pressed link too", () => {
    page("<h1>Naslov</h1>");
    document.getElementById("link")!.focus();
    focusAfterNavigation();
    expect(document.activeElement?.tagName).toBe("H1");
  });

  it("waits for a heading the page renders later", async () => {
    page("<p>Učitavanje</p>");
    focusAfterNavigation();
    expect(document.activeElement).toBe(document.body);
    document.getElementById("sadrzaj")!.insertAdjacentHTML("beforeend", "<h1>Kasni naslov</h1>");
    await wait(10);
    expect(document.activeElement?.textContent).toBe("Kasni naslov");
  });

  it("falls back to main when the page has no heading", async () => {
    page("<p>Bez naslova</p>");
    focusAfterNavigation(document, 20);
    await wait(60);
    expect(document.activeElement).toBe(document.getElementById("sadrzaj"));
  });

  it("leaves the focus where the page put it", () => {
    page("<h1>Naslov</h1><input id=\"f\" />");
    const field = document.getElementById("f")!;
    focusAfterNavigation();
    expect(document.activeElement?.tagName).toBe("H1");
    document.getElementById("link")!.focus();
    const cancel = focusAfterNavigation();
    field.focus();
    cancel();
    expect(document.activeElement).toBe(field);
  });

  it("does not steal focus the page took before it ran its own attempt", async () => {
    page("<p>Učitavanje</p><input id=\"f\" />");
    focusAfterNavigation(document, 20);
    document.getElementById("f")!.focus();
    document.getElementById("sadrzaj")!.insertAdjacentHTML("beforeend", "<h1>Naslov</h1>");
    await wait(60);
    expect(document.activeElement?.id).toBe("f");
  });

  it("skips a hidden heading", () => {
    page("<h1 hidden>Skriven</h1><h1>Vidljiv</h1>");
    focusAfterNavigation();
    expect(document.activeElement?.textContent).toBe("Vidljiv");
  });
});

describe("useFocusAfterNavigation", () => {
  const Probe = ({ screen }: { screen: string | null }): ReactNode => { useFocusAfterNavigation(screen); return null; };
  const show = (screen: string | null) => act(() => { root!.render(createElement(Probe, { screen })); });

  it("moves the focus on each new screen and does nothing for null", () => {
    page("<h1>Prvi</h1>");
    root = createRoot(document.createElement("div"));
    show(null);
    expect(document.activeElement).toBe(document.body);
    show("/student/moji-zadaci");
    expect(document.activeElement?.textContent).toBe("Prvi");
    document.getElementById("link")!.focus();
    document.querySelector("h1")!.textContent = "Drugi";
    show("/student/moji-zadaci");
    expect(document.activeElement?.id).toBe("link");
    show("/student/profil");
    expect(document.activeElement?.textContent).toBe("Drugi");
  });
});
