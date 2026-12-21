// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DEFAULT_SHORTCUT_SETTINGS, shellShortcut } from "../../shell/shortcuts/shell-shortcuts";
import { MentorButton, useMentorTools } from "./MentorTools";

vi.mock("@ductura/ui", () => ({ Dialog: () => null }));
vi.mock("@/components/editor/ogl-dialog/parts", () => ({ OglIcon: () => null }));
vi.mock("./MentorExport", () => ({ default: () => null }));
vi.mock("./MentorHelp", () => ({ MentorHelp: () => null }));
vi.mock("./MentorLibrary", () => ({ MentorLibrary: () => null }));
vi.mock("./MentorStats", () => ({ MentorStats: () => null }));
vi.mock("./WorkOutline", () => ({ goToHeading: vi.fn() }));

function Harness() {
  const { page, show } = useMentorTools(true, "synthetic-work");
  return h("div", {},
    h("button", { id: "unrelated" }, "Druga kontrola"),
    h("input", { "aria-label": "Bilješka" }),
    h(MentorButton, { open: () => show("menu") }),
    h("output", {}, page ?? "closed"),
  );
}

let root: ReturnType<typeof createRoot>;
let shellHelp: ReturnType<typeof vi.fn>;
const shellKey = (event: KeyboardEvent) => {
  // Exercise the real shell routing for the disputed key, independently of its unrelated chords.
  if (event.key === "?" && shellShortcut(event, DEFAULT_SHORTCUT_SETTINGS) === "shortcutList") {
    event.preventDefault();
    shellHelp();
  }
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  shellHelp = vi.fn();
  document.addEventListener("keydown", shellKey);
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root.render(h(Harness)));
});

afterEach(() => {
  document.removeEventListener("keydown", shellKey);
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const page = () => document.querySelector("output")?.textContent;
const controls = () => ({
  unrelated: document.querySelector<HTMLButtonElement>("#unrelated")!,
  mentor: document.querySelectorAll("button")[1]!,
  input: document.querySelector<HTMLInputElement>("input")!,
});

function press(el: HTMLElement, key: string, modifiers: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...modifiers });
  act(() => { el.dispatchEvent(event); });
  return event.defaultPrevented;
}

it("leaves a bare question mark on unrelated controls to the shell", () => {
  const { unrelated } = controls();
  unrelated.focus();
  expect(press(unrelated, "?", { shiftKey: true })).toBe(true);
  expect(shellHelp).toHaveBeenCalledOnce();
  expect(page()).toBe("closed");
});

it("handles the question mark on the focused mentor button before shell help", () => {
  const { mentor } = controls();
  mentor.focus();
  expect(document.activeElement).toBe(mentor);
  expect(press(mentor, "?", { shiftKey: true })).toBe(true);
  expect(shellHelp).not.toHaveBeenCalled();
  expect(page()).toBe("shortcuts");
});

it.each([{ ctrlKey: true }, { metaKey: true }])("preserves modifier shortcut %j outside an input", modifiers => {
  const { input, unrelated } = controls();
  input.focus();
  expect(press(input, "/", modifiers)).toBe(false);
  expect(page()).toBe("closed");
  unrelated.focus();
  expect(press(unrelated, "/", modifiers)).toBe(true);
  expect(page()).toBe("shortcuts");
});

it("preserves the mentor button's clickable menu", () => {
  act(() => controls().mentor.click());
  expect(page()).toBe("menu");
});
