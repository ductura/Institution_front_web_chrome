// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { NotificationBell } from "./index";
import { labels } from "./notification-labels.fixture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  host = null;
  document.body.replaceChildren();
  localStorage.clear();
});

function mount() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const entries = [{ id: "a", text: "Novi komentar na radu", when: "3. 11. 2026.", read: false, href: "/rad/a", kind: "comment" as const }];
  act(() => root!.render(<NotificationBell entries={entries} unread={1} status="ready" labels={labels} onOpenEntry={() => {}} defaultOpen />));
}

const button = (name: string | RegExp) => {
  const found = [...document.querySelectorAll("button")].find((b) =>
    typeof name === "string" ? b.textContent === name || b.getAttribute("aria-label") === name : name.test(b.textContent ?? ""));
  if (found === undefined) throw new Error(`no button ${String(name)}`);
  return found;
};
const views = () => [...document.querySelectorAll('[aria-label="Prikaz obavijesti"] button')].map((b) => b.textContent);

describe("NotificationBell archive", () => {
  it("moves a line to its own view and takes it back with Poništi", () => {
    mount();
    act(() => button("Mogućnosti: Novi komentar na radu").click());
    act(() => button(labels.hideOne).click());
    expect(views()).toEqual(["Sve", "Nepročitane (0)", "Pročitane", "Arhivirano (1)"]);
    expect(document.querySelector('[aria-live="polite"]')?.textContent).toBe("Premješteno u arhivu.");

    act(() => button(/^Arhivirano/).click());
    expect(document.body.textContent).toContain("Novi komentar na radu");

    act(() => button("Poništi").click());
    expect(views()).toEqual(["Sve", "Nepročitane (1)", "Pročitane", "Arhivirano (0)"]);
    expect([...document.querySelectorAll("button")].some((b) => b.textContent === "Poništi")).toBe(false);
  });
});
