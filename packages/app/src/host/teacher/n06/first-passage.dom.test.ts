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

function open(name: string, submitted = false) {
  const root = document.createElement("section");
  document.body.append(root);
  const screens = new Map<string, Screen>();
  const env = vm.createContext({ GLYPHS: {}, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  env.window = env;
  const load = (file: string) => vm.runInContext(
    readFileSync(join(import.meta.dirname, "../../../../public/studio60/studio", file), "utf8"), env);
  load("core.js");
  const feed = { rounds: [], available: true, submitted, topics: [] as string[] };
  if (name === "live") env.D30.host = { defence: () => feed };
  env.D30.register = (key: string, tool: Screen) => screens.set(key, tool);
  load(name === "passport" || name === "desk" ? "worktable.js" : "committee.js");
  const tool = screens.get(name)!;
  let release: (() => void) | undefined;
  const c = {
    key: next.key, privateReview: true, teacher: true, imported: false, root, ui: {}, data: {}, sources: [], uid: () => "note1", save: vi.fn(),
    blocks: [] as (typeof passage)[], comment: vi.fn(), record: vi.fn(), go: vi.fn(), args: {}, title: "Vrt",
    redraw() { c.refresh(); },
    refresh() {
      release?.();
      root.innerHTML = tool.render(c);
      const stage = root.querySelector<HTMLElement>(".wt-stage");
      if (stage) stage.scrollIntoView = vi.fn();
      release = tool.mount(c);
    },
  };
  c.refresh();
  function action(cmd: string, id = "") {
    const button = document.createElement("button");
    button.dataset.cmid = id;
    tool.action(c, cmd, button);
  }
  return { c, tool, release: () => release?.(), action, feed, listeners: env.addEventListener };
}

it("keeps a defence selection when other discussion topics change but reacts to a locked submission", () => {
  const { c, feed, listeners, release } = open("live");
  c.blocks = next.blocks;
  c.refresh();
  const [, refresh] = listeners.mock.calls.at(-1)!;
  const field = c.root.querySelector<HTMLTextAreaElement>("#cm-question")!;
  field.focus();
  field.value = "Koji vrt?";
  field.setSelectionRange(2, 5);
  feed.topics.push("Drugi razgovor");
  refresh();
  expect(c.go).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(field);
  expect([field.selectionStart, field.selectionEnd]).toEqual([2, 5]);
  feed.submitted = true;
  refresh();
  expect(c.go).toHaveBeenCalledExactlyOnceWith("live", c.args);
  release();
});

it("previews the current defence question and restores its selection on return", () => {
  const { c, action, release } = open("live", true);
  c.blocks = next.blocks;
  c.refresh();
  const question = () => c.root.querySelector<HTMLTextAreaElement>("#cm-question")!;
  question().value = "Koji vrt?";
  question().setSelectionRange(2, 5, "backward");
  action("cm-preview-role", "toolbar");
  expect(c.root.querySelector(".cm-root h3")?.textContent).toBe("Koji vrt?");
  expect(document.activeElement?.id).toBe("cm-preview");
  action("cm-preview-role");
  expect(question().value).toBe("Koji vrt?");
  expect([question().selectionStart, question().selectionEnd, question().selectionDirection]).toEqual([2, 5, "backward"]);
  expect(document.activeElement?.getAttribute("data-cmid")).toBe("toolbar");
  expect(c.comment).not.toHaveBeenCalled();
  release();
});

it("distinguishes sample practice from a question about a locked submission", () => {
  const { c, action, release } = open("live", true);
  c.blocks = next.blocks;
  c.refresh();
  const practice = c.root.querySelector('[data-do="cm-example"][data-sys="preview"]')!;
  expect(practice.getAttribute("aria-description")).toContain("oglednom radu");
  expect(c.root.querySelector("aside")?.textContent).toContain("oglednim radom");
  expect(c.root.querySelector(".cm-locked")?.textContent).toContain("vrati rad na doradu");
  expect(c.root.querySelector('[data-do="cm-invite"]')).toBeNull();
  const question = c.root.querySelector<HTMLTextAreaElement>("#cm-question")!;
  question.value = "Koji vrt?";
  action("cm-start");
  expect(c.comment).toHaveBeenCalledExactlyOnceWith(passage.id, question.value,
    expect.objectContaining({ pid: passage.id, text: passage.text }));
  expect(c.record).not.toHaveBeenCalled();
  release();
});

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

it("keeps slide drafts separate when browsing and never projects or stores unsaved edits", () => {
  const { c, action, release } = open("slides");
  const field = (name: string) => c.root.querySelector<HTMLInputElement>("#cm-" + name)!;
  const fill = (name: string, value: string) => {
    field(name).value = value;
    field(name).dispatchEvent(new Event(name === "theme" ? "change" : "input"));
  };
  c.blocks = [passage, { ...passage, id: "p2", heading: "Zaključak", text: "Jedan. Dva." }];
  action("cm-add");
  fill("caption", "Prvi");
  action("cm-save-slide");
  action("cm-edit");
  fill("search", "Zaključak");
  const second = '[data-do="cm-frag"][data-cmid="1"]';
  c.root.querySelector<HTMLButtonElement>(second)!.focus();
  action("cm-frag", "1");
  expect(document.activeElement).toBe(c.root.querySelector(second));
  fill("notes", "Privatno");
  fill("theme", "berry");
  action("cm-add");
  expect(field("notes").value).toBe("");
  fill("caption", "Drugi");
  fill("search", "Nema rezultata");
  action("cm-slide", "note1");
  action("cm-present");
  expect(c.root.querySelector("#cm-stage")?.textContent).toContain("Prvi");
  expect(c.root.textContent).not.toContain("Privatno");
  expect(JSON.stringify(c.data)).not.toMatch(/Privatno|Drugi/);
  action("cm-leave");
  action("cm-slide-mode");
  action("cm-edit");
  expect(field("notes").value).toBe("Privatno");
  expect(field("theme").value).toBe("berry");
  expect(field("search").value).toBe("Zaključak");
  expect(field("source").value).toBe("p2");
  expect(c.root.querySelector("#cm-copy mark")?.textContent).toBe("Dva.");
  action("cm-slide", "note1");
  c.blocks[1] = { ...passage, id: "p2", heading: "Zaključak", text: "Promijenjeni tekst." };
  action("cm-edit");
  expect(c.root.querySelector("#cm-copy mark")).toBeNull();
  expect(field("notes").value).toBe("Privatno");
  action("cm-cancel");
  action("cm-edit");
  expect(field("notes").value).toBe("");
  expect(field("source").value).toBe("p1");
  action("cm-add");
  expect(field("caption").value).toBe("Drugi");
  expect(field("source").disabled).toBe(true);
  action("cm-cancel");
  action("cm-add");
  expect(field("caption").value).toBe("");
  expect(field("search").value).toBe("");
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

it.each(["live", "slides"])("preserves the selected occurrence of a repeated phrase in %s", name => {
  const { c, action, release } = open(name);
  c.blocks = [{ ...passage, text: "Prvi vrt i drugi vrt." }];
  Object.assign(c, { selected: "p1", quote: "vrt", anchor: { id: "p1", offset: 17, quote: "vrt" } });
  if (name === "slides") action("cm-add");
  else c.refresh();
  const mark = c.root.querySelector("#cm-copy mark");
  expect(mark?.textContent).toBe("vrt");
  expect(mark?.previousSibling?.textContent).toBe("Prvi vrt i drugi ");
  if (name === "live") {
    c.root.querySelector<HTMLTextAreaElement>("#cm-question")!.value = "Drugi vrt?";
    action("cm-start");
    expect(c.comment).toHaveBeenCalledWith("p1", "Drugi vrt?", expect.objectContaining({ from: 17, to: 20 }));
  }
  action("cm-whole");
  expect(c.root.querySelector("#cm-copy mark")?.textContent).toBe("Prvi vrt i drugi vrt.");
  release();
});
