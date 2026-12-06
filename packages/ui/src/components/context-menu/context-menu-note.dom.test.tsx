// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { ContextMenu } from "./ContextMenu";
import { menuFocusTarget, type MenuEntry } from "./menu-logic";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const entries: MenuEntry[] = [
  { kind: "heading", label: "Izvezi" },
  { kind: "item", id: "print", label: "Pregled ispisa" },
  { kind: "item", id: "copy", label: "Stavi tekst rada u međuspremnik" },
  { kind: "note", label: "Brojeve stranica upisuje Word pri izvozu." },
];

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  host = null;
  document.body.replaceChildren();
});

describe("ContextMenu note", () => {
  it("shows the note as plain text: not a menu item, not focusable", () => {
    host = document.createElement("div");
    document.body.append(host);
    const r = createRoot(host);
    root = r;
    act(() => r.render(<ContextMenu anchor={{ x: 10, y: 10 }} entries={entries} label="Izvezi" onSelect={() => undefined} onClose={() => undefined} />));
    const note = Array.from(document.querySelectorAll<HTMLElement>('[role="menu"] > *')).find((el) => el.textContent?.startsWith("Brojeve"));
    expect(note).toBeDefined();
    expect(note?.getAttribute("role")).toBe("none");
    expect(note?.getAttribute("aria-hidden")).toBeNull();
    expect(note?.getAttribute("aria-disabled")).toBeNull();
    expect(note?.tagName).not.toBe("BUTTON");
    expect(document.querySelectorAll('[role="menuitem"]')).toHaveLength(2);
  });

  it("is skipped by arrow keys, Home and End", () => {
    expect(menuFocusTarget(entries, 2, "ArrowDown")).toBe(1);
    expect(menuFocusTarget(entries, 1, "ArrowUp")).toBe(2);
    expect(menuFocusTarget(entries, 1, "End")).toBe(2);
    expect(menuFocusTarget(entries, 2, "Home")).toBe(1);
  });
});
