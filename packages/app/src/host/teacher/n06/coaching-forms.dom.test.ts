// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { expect, it, vi } from "vitest";

type Screen = {
  render(context: object): string;
  mount(context: object): (() => void) | undefined;
  action(context: object, command: string, button: HTMLElement): void;
};
const blocks = [
  { id: "p1", kind: "p", heading: "Uvod", text: "Pitanje za rad." },
  { id: "p2", kind: "p", heading: "Metoda", text: "Metoda istraživanja." },
];

function review(name: string) {
  const root = document.createElement("div"), events = new EventTarget();
  const env = vm.createContext({ GLYPHS: {}, document,
    addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events) });
  env.window = env;
  const load = (file: string) => vm.runInContext(
    readFileSync(join(import.meta.dirname, "../../../../public/studio60/studio", file), "utf8"), env);
  load("core.js");
  const screens = new Map<string, Screen>();
  env.D30.register = (key: string, screen: Screen) => screens.set(key, screen);
  const feed = { available: true, submitted: false, topics: [] };
  env.D30.host = { discussion: () => feed };
  for (const file of ["coaching.js", "mentoring.js", "creative.js"]) load(file);
  const tool = screens.get(name)!;
  let cleanup: (() => void) | undefined;
  const context = {
    host: "mentor", teacher: true, privateReview: true, title: "Test", version: "V1",
    blocks, root, data: {}, ui: {}, selected: "p1", uid: () => "one", now: () => "Danas",
    comment: vi.fn(), go: vi.fn(), pick: vi.fn(), toast: vi.fn(),
    refresh() {
      cleanup?.();
      root.innerHTML = tool.render(context);
      cleanup = tool.mount(context);
    },
  };
  const field = (key: string) => root.querySelector<HTMLInputElement>("#cc-" + key)!;
  function fill(key: string, value: string) {
    const input = field(key);
    input.value = value;
    input.dispatchEvent(new Event(input.tagName === "SELECT" ? "change" : "input"));
  }
  return { context, tool, field, fill, events, feed };
}

it.each(["defense", "hints", "coMentor", "lenses", "voice", "ink"])(
  "%s only requests a first paragraph refresh for the empty review", name => {
    const { tool, context } = review(name);
    expect(tool.render({ ...context, blocks: [] })).toContain("data-await-first-text");
    expect(tool.render(context)).not.toContain("data-await-first-text");
  });

it.each([
  ["defense", "question", "cancel-q"], ["hints", "hint-1", "hint-cancel"], ["coMentor", "lead", "pair-cancel"],
])("%s keeps the selected paragraph and private exercise until explicit cancellation", (name, key, cancel) => {
  const { context, tool, field, fill } = review(name);
  context.refresh();
  fill("anchor", "p2");
  fill(key, "Privatna priprema.");
  context.refresh();
  expect(field("anchor").value).toBe("p2");
  expect(field(key).value).toBe("Privatna priprema.");
  expect(JSON.stringify(context.data)).not.toContain("Privatna priprema.");
  expect(context.comment).not.toHaveBeenCalled();
  tool.action(context, "cc-" + cancel, context.root);
  context.refresh();
  expect(field(key).value).toBe("");
});

it("a discussion update preserves the teacher's selection while composing a hint", () => {
  const { context, field, fill, events, feed } = review("hints");
  document.body.append(context.root);
  try {
    context.refresh();
    fill("hint-1", "Prvi trag.");
    field("hint-1").focus();
    field("hint-1").setSelectionRange(2, 6);
    feed.available = false;
    events.dispatchEvent(new Event("studio-discussion"));
    expect(document.activeElement).toBe(field("hint-1"));
    expect([field("hint-1").selectionStart, field("hint-1").selectionEnd]).toEqual([2, 6]);
  } finally { context.root.remove(); }
});

it("a defense draft never follows replaced text even if the paragraph identifier stays the same", () => {
  const { context, field, fill } = review("defense");
  context.refresh();
  fill("question", "Što želiš dokazati?");
  context.blocks = blocks.map(block => ({ ...block, text: "Zamijenjen ulomak." }));
  context.refresh();
  expect(field("question").value).toBe("");
  expect(context.comment).not.toHaveBeenCalled();
});
