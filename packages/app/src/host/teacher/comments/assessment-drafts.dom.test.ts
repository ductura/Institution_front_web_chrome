// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { afterEach, expect, it } from "vitest";

type Screen = {
  firstText(context: object): boolean;
  render(context: object): string;
  mount(context: object): (() => void) | undefined;
  action(context: object, command: string, button: HTMLElement): void;
};

afterEach(() => document.body.replaceChildren());

function review(name = "rubric") {
  const root = document.createElement("div");
  document.body.append(root);
  const screens = new Map<string, Screen>();
  const events = new EventTarget();
  const env = vm.createContext({ GLYPHS: {}, window: events });
  const load = (file: string) => vm.runInContext(
    readFileSync(join(import.meta.dirname, "../../../../public/studio60/studio", file), "utf8"), env);
  load("core.js");
  const discussion = { available: true, submitted: false, topics: [] };
  env.window.D30.register = (key: string, screen: Screen) => screens.set(key, screen);
  env.window.D30.host = { discussion: () => discussion };
  load("assessment.js");
  const screen = screens.get(name)!;
  let id = 0;
  let cleanup: (() => void) | undefined;
  const c = {
    host: "mentor", teacher: true, privateReview: true, title: "Test", version: "",
    uid: () => String(++id), data: {}, ui: {}, blocks: [] as object[], selected: "", root,
    refresh() {
      cleanup?.();
      root.innerHTML = screen.render(c);
      cleanup = screen.mount(c);
    },
  };
  c.refresh();
  const field = (key: string) => root.querySelector<HTMLInputElement | HTMLTextAreaElement>("#as-" + key)!;
  const click = (key: string) => screen.action(c, "as-" + key, root.querySelector<HTMLElement>(`[data-do="as-${key}"]`)!);
  const firstText = () => screen.firstText(c);
  const receive = () => {
    discussion.available = false;
    events.dispatchEvent(new Event("studio-discussion"));
  };
  return { c, firstText, field, click, receive };
}

it("allows a first paragraph to refresh an idle blind review, standards and rubric", () => {
  for (const name of ["blind", "standards", "rubric"]) {
    const { c, firstText } = review(name);
    expect(firstText()).toBe(true);
    c.blocks = [{ id: "p1", kind: "p", chapter: 1, heading: "Uvod", text: "Prvi odlomak." }];
    c.refresh();
    const target = { blind: "#as-blind-note", standards: "[data-do=as-discussion-share]", rubric: "[data-do=as-link]" }[name]!;
    expect(c.root.querySelector(target)).not.toBeNull();
  }
});

it("keeps a private criterion form on return and discards it on explicit cancellation", () => {
  const { c, firstText, field, click } = review();
  click("new");
  field("title").value = "Jasnoća";
  field("desc").value = "Opiši uzorak.";
  field("desc").dispatchEvent(new Event("input"));
  expect(firstText()).toBe(false);
  c.refresh();
  expect(field("title").value).toBe("Jasnoća");
  expect(field("desc").value).toBe("Opiši uzorak.");
  expect(JSON.stringify(c.data)).not.toContain("Opiši uzorak.");
  click("cancel");
  click("new");
  expect(field("title").value).toBe("");
  expect(field("desc").value).toBe("");
});

it("keeps an active rating explanation and the cursor across discussion updates", () => {
  const { c, firstText, field, receive } = review();
  const text = field("explain");
  text.focus();
  text.value = "Privatno mišljenje.";
  text.setSelectionRange(2, 6);
  expect(firstText()).toBe(false);
  receive();
  const next = field("explain");
  expect(next).not.toBe(text);
  expect(document.activeElement).toBe(next);
  expect(next.value).toBe("Privatno mišljenje.");
  expect([next.selectionStart, next.selectionEnd]).toEqual([2, 6]);
  expect(JSON.stringify(c.data)).not.toContain("Privatno mišljenje.");
});
