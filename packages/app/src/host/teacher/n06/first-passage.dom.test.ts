// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { afterEach, expect, it, vi } from "vitest";

type Screen = {
  render(c: object): string;
  mount(c: object): (() => void) | undefined;
  firstText(c: object, next: object): boolean;
  action(c: object, command: string, button: HTMLElement): void;
};
const passage = { id: "p1", kind: "p", heading: "Uvod", text: "Vrtovi <primjer>." };
const next = { key: "review.live", blocks: [passage] };
afterEach(() => document.body.replaceChildren());

function open(name: string) {
  const root = document.createElement("section");
  document.body.append(root);
  const screens = new Map<string, Screen>();
  const env = vm.createContext({ GLYPHS: {}, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  env.window = env;
  const load = (file: string) => vm.runInContext(
    readFileSync(join(import.meta.dirname, "../../../../public/studio60/studio", file), "utf8"), env);
  load("core.js");
  env.D30.register = (key: string, tool: Screen) => screens.set(key, tool);
  load(name === "passport" || name === "desk" ? "worktable.js" : "committee.js");
  const tool = screens.get(name)!;
  let release: (() => void) | undefined;
  const c = {
    key: next.key, privateReview: true, teacher: true, imported: false, root, ui: {}, data: {}, sources: [], uid: () => "note1", save: vi.fn(),
    blocks: [] as (typeof passage)[], comment: vi.fn(), record: vi.fn(), args: {}, title: "Vrt",
    refresh() {
      release?.();
      root.innerHTML = tool.render(c);
      const stage = root.querySelector<HTMLElement>(".wt-stage");
      if (stage) stage.scrollIntoView = vi.fn();
      release = tool.mount(c);
    },
  };
  c.refresh();
  return { c, tool, release: () => release?.(), action: (cmd: string) => tool.action(c, cmd, document.createElement("button")) };
}

it.each(["live", "slides"])("shows the first real passage when %s was opened before writing", (name) => {
  const { c, tool, action, release } = open(name);
  if (name === "slides") action("cm-add");
  expect(c.root.querySelector("#cm-copy")).toBeNull();
  expect(tool.firstText(c, next)).toBe(true);
  c.blocks = next.blocks;
  c.refresh();
  expect(c.root.querySelector("#cm-copy mark")?.textContent).toBe(passage.text);
  expect(c.root.querySelector(name === "slides" ? "#cm-caption" : "#cm-question")).not.toBeNull();
  expect(c.comment).not.toHaveBeenCalled();
  release();
});

it("adds new passport link options in place without attaching or sending the private draft", () => {
  const { c, tool, action } = open("passport");
  action("add");
  const entry = c.root.querySelector<HTMLTextAreaElement>("#wt-entry")!;
  const link = c.root.querySelector<HTMLSelectElement>("#wt-linked")!;
  entry.focus();
  entry.value = "Privatna ideja";
  entry.dispatchEvent(new Event("input"));
  entry.setSelectionRange(3, 5);
  expect(tool.firstText(c, { ...next, key: "other" })).toBe(false);
  expect(link.options).toHaveLength(1);
  expect(tool.firstText(c, next)).toBe(false);
  expect(document.activeElement).toBe(entry);
  expect([entry.selectionStart, entry.selectionEnd]).toEqual([3, 5]);
  expect(entry.value).toBe("Privatna ideja");
  expect(link.value).toBe("");
  expect(link.options[1]?.text).toContain(passage.text);
  expect(c.record).not.toHaveBeenCalled();
  expect(c.comment).not.toHaveBeenCalled();
  link.value = passage.id;
  action("prepare-entry");
  expect(c.comment).toHaveBeenCalledExactlyOnceWith(passage.id, entry.value);
});

it("offers the first paragraph on the desk without rebuilding the active note or adding a card", () => {
  const { c, tool } = open("desk");
  const area = c.root.querySelector<HTMLTextAreaElement>("[data-note]")!;
  area.focus();
  area.value = "Pitanje o uvodu.";
  area.dispatchEvent(new Event("input"));
  expect(c.root.querySelector("#wt-item")).toBeNull();
  expect(tool.firstText(c, next)).toBe(false);
  expect(document.activeElement).toBe(area);
  expect(area.value).toBe("Pitanje o uvodu.");
  expect(c.root.querySelector("#wt-item")?.textContent).toContain(passage.text);
  expect(c.root.querySelectorAll(".wt-card")).toHaveLength(1);
  tool.action(c, "add", c.root.querySelector<HTMLElement>(".wt-picker [data-do=add]")!);
  expect(c.root.querySelector(".wt-ptext")?.textContent).toBe(passage.text);
  expect(c.root.querySelector<HTMLTextAreaElement>("[data-note]")?.value).toBe(area.value);
});
